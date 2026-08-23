#ifndef _WIN32
/* Expose readlink() when compiling with -std=c11 on glibc (Debian). */
#define _POSIX_C_SOURCE 200809L
#endif

#include "common.h"
#include "device.h"
#include "font.h"
#include "json.h"
#include "label.h"
#include "layout.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>

#ifdef _WIN32
#include <windows.h>
#else
#include <dirent.h>
#include <unistd.h>
#endif

int print_raw(const char *printer, const unsigned char *data, int len,
              char *err, size_t errsz);
int print_list_printers(char *out, size_t outsz);

static const char *find_opt(int argc, char **argv, const char *name) {
    int i;
    for (i = 0; i < argc; i++) {
        if (strcmp(argv[i], name) == 0 && i + 1 < argc) return argv[i + 1];
    }
    return NULL;
}

static int has_flag(int argc, char **argv, const char *name) {
    int i;
    for (i = 0; i < argc; i++)
        if (strcmp(argv[i], name) == 0) return 1;
    return 0;
}

static int int_opt(int argc, char **argv, const char *name, int dflt,
                   int min, int max) {
    const char *raw = find_opt(argc, argv, name);
    char *end = NULL;
    long value;
    if (!raw) return dflt;
    value = strtol(raw, &end, 10);
    if (!*raw || (end && *end) || value < min || value > max) return -1;
    return (int)value;
}

static const char *env_or(const char *name, const char *dflt) {
    const char *v = getenv(name);
    return v && *v ? v : dflt;
}

static int dir_exists(const char *path) {
    struct stat st;
    return stat(path, &st) == 0 && S_ISDIR(st.st_mode);
}

/* Zoekt "templates" of "fonts" naast de executable (build/../<naam>) in plaats
   van alleen relatief aan de werkmap. Zo werkt de CLI ook als hij vanuit een
   andere map wordt aangeroepen, bijvoorbeeld via npm vanuit de projectroot.
   Valt terug op de kale naam als het niet lukt. */
static const char *resource_dir(const char *name) {
    static char buf[2][1024];
    static int slot = 0;
    char exe[1024];
    char *p;
    size_t n;
    char *out = buf[slot & 1];
    slot++;

#ifdef _WIN32
    n = (size_t)GetModuleFileNameA(NULL, exe, (DWORD)sizeof(exe));
    if (n == 0 || n >= sizeof(exe)) return name;
    for (p = exe; *p; p++)
        if (*p == '\\') *p = '/';
#else
    {
        ssize_t r = readlink("/proc/self/exe", exe, sizeof(exe) - 1);
        if (r <= 0) return name;
        exe[r] = 0;
        n = (size_t)r;
    }
#endif
    (void)n;
    /* exe -> .../labelgen/build/bakelabel : twee niveaus omhoog is labelgen/ */
    p = strrchr(exe, '/');
    if (!p) return name;
    *p = 0;
    p = strrchr(exe, '/');
    if (!p) return name;
    *p = 0;

    snprintf(out, 1024, "%s/%s", exe, name);
    if (dir_exists(out)) return out;
    return name;
}

static char *read_file_or_die(const char *path) {
    char *data;
    if (strcmp(path, "-") == 0) {
        size_t cap = 65536, len = 0;
        char *buf = xmalloc(cap);
        int ch;
        while ((ch = getchar()) != EOF) {
            if (len + 2 >= cap) {
                cap *= 2;
                buf = realloc(buf, cap);
            }
            buf[len++] = (char)ch;
        }
        buf[len] = 0;
        return buf;
    }
    data = read_file(path, NULL);
    if (!data) {
        fprintf(stderr, "kan bestand niet lezen: %s\n", path);
        exit(2);
    }
    return data;
}

static char *load_template(const char *templatedir, const char *id) {
    char path[1024];
    snprintf(path, sizeof(path), "%s/%s.json", templatedir, id);
    return read_file(path, NULL);
}

static int cmd_validate(int argc, char **argv) {
    const char *file = argv[2];
    char *data;
    Jv *root;
    LabelDoc *doc;
    Jv *issues;
    char *dump;
    int has_errors;
    (void)argc;
    if (!file) {
        fprintf(stderr, "gebruik: bakelabel validate <product.json>\n");
        return 2;
    }
    data = read_file_or_die(file);
    root = jv_parse(data);
    if (!root) {
        fprintf(stderr, "ongeldige product-JSON\n");
        free(data);
        return 2;
    }
    doc = label_parse(root);
    issues = label_issues(doc);
    dump = jv_dump(issues);
    printf("%s\n", dump);
    free(dump);
    has_errors = jv_array_len(jv_obj_get(issues, "errors")) > 0;
    jv_free(issues);
    label_free(doc);
    jv_free(root);
    free(data);
    return has_errors ? 1 : 0;
}

static void write_raster_file(const unsigned char *data, int len,
                              const char *path) {
    FILE *f = fopen(path, "wb");
    if (!f) {
        fprintf(stderr, "kan niet schrijven: %s\n", path);
        exit(2);
    }
    fwrite(data, 1, (size_t)len, f);
    fclose(f);
}

static Fonts *load_fonts(const char *fontdir) {
    Fonts *fonts = fonts_new();
    if (fontdir) fonts_load_dir(fonts, fontdir);
    return fonts;
}

static int cmd_render(int argc, char **argv) {
    const char *file = argv[2];
    const char *templatedir =
        find_opt(argc, argv, "--templatedir") ? find_opt(argc, argv, "--templatedir")
                                              : env_or("BAKELABEL_TEMPLATES", resource_dir("templates"));
    const char *fontdir =
        find_opt(argc, argv, "--fontdir") ? find_opt(argc, argv, "--fontdir")
                                          : env_or("BAKELABEL_FONTS", resource_dir("fonts"));
    const char *tid = find_opt(argc, argv, "--template");
    const char *model = find_opt(argc, argv, "--model");
    const char *out = find_opt(argc, argv, "--out");
    const char *raw = find_opt(argc, argv, "--raw");
    const char *lm = find_opt(argc, argv, "--length-mm");
    const char *font = find_opt(argc, argv, "--font");
    double length_mm = lm ? atof(lm) : 0;
    char *product, *tpl = NULL;
    Fonts *fonts;
    RenderResult *r;
    Jv *info;
    char *dump;
    (void)argc;

    if (!file || !tid) {
        fprintf(stderr,
                "gebruik: bakelabel render <product.json> --template <id> "
                "[--model QL-700] [--length-mm N] [--fontdir D] [--out f.png] "
                "[--raw f.bin]\n");
        return 2;
    }
    product = read_file_or_die(file);
    tpl = load_template(templatedir, tid);
    if (!tpl) {
        fprintf(stderr, "template niet gevonden: %s/%s.json\n", templatedir,
                tid);
        free(product);
        return 2;
    }
    fonts = load_fonts(fontdir);
    r = render_job(product, tpl, model, length_mm, fonts, font, 1,
                   raw != NULL, 1);
    if (!out) out = "label.png";
    if (r->png_base64) {
        int plen = 0;
        unsigned char *png = base64_decode(r->png_base64, &plen);
        if (png) {
            FILE *f = fopen(out, "wb");
            if (!f) {
                fprintf(stderr, "kan niet schrijven: %s\n", out);
                free(png);
                return 2;
            }
            fwrite(png, 1, (size_t)plen, f);
            fclose(f);
            free(png);
        }
    }

    info = jv_obj();
    jv_obj_set(info, "width", jv_num((double)r->width));
    jv_obj_set(info, "height", jv_num((double)r->height));
    jv_obj_set(info, "width_mm", jv_num((double)r->width_mm));
    jv_obj_set(info, "height_mm", jv_num((double)r->height_mm));
    jv_obj_set(info, "model", jv_str(r->model));
    jv_obj_set(info, "label_size", jv_str(r->label_size));
    jv_obj_set(info, "ink_dots", jv_num((double)r->ink_dots));
    {
        char *iss = jv_dump(r->issues);
        Jv *iss_jv = jv_parse(iss);
        free(iss);
        jv_obj_set(info, "issues", iss_jv);
    }
    if (raw) write_raster_file(r->raster, r->raster_len, raw);
    dump = jv_dump(info);
    printf("%s\n", dump);
    free(dump);
    jv_free(info);
    render_result_free(r);
    fonts_free(fonts);
    free(tpl);
    free(product);
    return 0;
}

static int cmd_print(int argc, char **argv) {
    const char *file = argv[2];
    const char *templatedir =
        find_opt(argc, argv, "--templatedir") ? find_opt(argc, argv, "--templatedir")
                                              : env_or("BAKELABEL_TEMPLATES", resource_dir("templates"));
    const char *fontdir =
        find_opt(argc, argv, "--fontdir") ? find_opt(argc, argv, "--fontdir")
                                          : env_or("BAKELABEL_FONTS", resource_dir("fonts"));
    const char *tid = find_opt(argc, argv, "--template");
    const char *model = find_opt(argc, argv, "--model");
    const char *printer = find_opt(argc, argv, "--printer");
    const char *out = find_opt(argc, argv, "--out");
    const char *lm = find_opt(argc, argv, "--length-mm");
    const char *font = find_opt(argc, argv, "--font");
    double length_mm = lm ? atof(lm) : 0;
    int force = has_flag(argc, argv, "--force");
    int dry = has_flag(argc, argv, "--dry-run");
    int no_cut = has_flag(argc, argv, "--no-cut");
    int count = int_opt(argc, argv, "--count", 1, 1, 100);
    char *product, *tpl;
    Fonts *fonts;
    RenderResult *r;
    Jv *info;
    char *dump;

    if (!file || !tid) {
        fprintf(stderr,
                "gebruik: bakelabel print <product.json> --template <id> "
                "--printer NAME [--count N] [--force] [--dry-run] [--no-cut] [--out f.bin]\n");
        return 2;
    }
    if (count < 1) {
        fprintf(stderr, "--count moet een geheel getal van 1 t/m 100 zijn\n");
        return 2;
    }
    product = read_file_or_die(file);
    tpl = load_template(templatedir, tid);
    if (!tpl) {
        fprintf(stderr, "template niet gevonden: %s/%s.json\n", templatedir,
                tid);
        free(product);
        return 2;
    }
    fonts = load_fonts(fontdir);
    r = render_job(product, tpl, model, length_mm, fonts, font, 0, 1,
                   !no_cut);
    if (render_result_has_errors(r) && !force) {
        char *iss = jv_dump(r->issues);
        printf("%s\n", iss);
        free(iss);
        render_result_free(r);
        fonts_free(fonts);
        free(tpl);
        free(product);
        return 1;
    }
    if (!r->raster || r->raster_len <= 0 || r->ink_dots <= 0) {
        fprintf(stderr, "printen gestopt: het gerenderde etiket is leeg\n");
        render_result_free(r);
        fonts_free(fonts);
        free(tpl);
        free(product);
        return 2;
    }
    if (out) {
        write_raster_file(r->raster, r->raster_len, out);
    } else if (!dry) {
        if (!printer) {
            const char *envp = getenv("BAKELABEL_PRINTER");
            printer = envp && *envp ? envp : NULL;
        }
        if (!printer) {
            fprintf(stderr,
                    "geen printer opgegeven (--printer, of BAKELABEL_PRINTER)\n");
            render_result_free(r);
            fonts_free(fonts);
            free(tpl);
            free(product);
            return 2;
        }
        {
            char err[512];
            int copy;
            for (copy = 0; copy < count; copy++) {
                if (print_raw(printer, r->raster, r->raster_len, err,
                              sizeof(err)) != 0) {
                    fprintf(stderr, "printen mislukt bij exemplaar %d van %d: %s\n",
                            copy + 1, count, err);
                    render_result_free(r);
                    fonts_free(fonts);
                    free(tpl);
                    free(product);
                    return 2;
                }
            }
        }
    }
    info = jv_obj();
    jv_obj_set(info, "ok", jv_bool(1));
    jv_obj_set(info, "bytes", jv_num((double)r->raster_len));
    jv_obj_set(info, "total_bytes", jv_num((double)r->raster_len * count));
    jv_obj_set(info, "count", jv_num((double)count));
    jv_obj_set(info, "autocut", jv_bool(no_cut ? 0 : 1));
    jv_obj_set(info, "ink_dots", jv_num((double)r->ink_dots));
    jv_obj_set(info, "printer", jv_str(printer ? printer : ""));
    jv_obj_set(info, "dry_run", jv_bool(dry ? 1 : 0));
    dump = jv_dump(info);
    printf("%s\n", dump);
    free(dump);
    jv_free(info);
    render_result_free(r);
    fonts_free(fonts);
    free(tpl);
    free(product);
    return 0;
}

static int cmd_printers(void) {
    char buf[65536];
    print_list_printers(buf, sizeof(buf));
    printf("%s\n", buf);
    return 0;
}

static int cmd_templates(int argc, char **argv) {
    const char *templatedir =
        find_opt(argc, argv, "--templatedir") ? find_opt(argc, argv, "--templatedir")
                                              : env_or("BAKELABEL_TEMPLATES", resource_dir("templates"));
    Jv *arr = jv_arr();
#ifdef _WIN32
    {
        char pattern[1024];
        WIN32_FIND_DATAA fd;
        HANDLE h;
        snprintf(pattern, sizeof(pattern), "%s\\*.json", templatedir);
        h = FindFirstFileA(pattern, &fd);
        if (h != INVALID_HANDLE_VALUE) {
            do {
                char full[1024];
                char *data;
                Jv *root;
                if (fd.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) continue;
                snprintf(full, sizeof(full), "%s\\%s", templatedir, fd.cFileName);
                data = read_file(full, NULL);
                if (!data) continue;
                root = jv_parse(data);
                if (root) {
                    Jv *entry = jv_obj();
                    jv_obj_set(entry, "id",
                               jv_str(jv_get_str(root, "id", fd.cFileName)));
                    jv_obj_set(entry, "name",
                               jv_str(jv_get_str(root, "name", fd.cFileName)));
                    jv_arr_push(arr, entry);
                    jv_free(root);
                }
                free(data);
            } while (FindNextFileA(h, &fd));
            FindClose(h);
        }
    }
#else
    {
        DIR *d = opendir(templatedir);
        struct dirent *e;
        if (d) {
            while ((e = readdir(d)) != NULL) {
                size_t n = strlen(e->d_name);
                char full[1024];
                char *data;
                Jv *root;
                if (n < 6 || strcmp(e->d_name + n - 5, ".json") != 0) continue;
                snprintf(full, sizeof(full), "%s/%s", templatedir, e->d_name);
                data = read_file(full, NULL);
                if (!data) continue;
                root = jv_parse(data);
                if (root) {
                    Jv *entry = jv_obj();
                    jv_obj_set(entry, "id",
                               jv_str(jv_get_str(root, "id", e->d_name)));
                    jv_obj_set(entry, "name",
                               jv_str(jv_get_str(root, "name", e->d_name)));
                    jv_arr_push(arr, entry);
                    jv_free(root);
                }
                free(data);
            }
            closedir(d);
        }
    }
#endif
    {
        char *dump = jv_dump(arr);
        printf("%s\n", dump);
        free(dump);
    }
    jv_free(arr);
    return 0;
}

static int cmd_fonts(int argc, char **argv) {
    const char *fontdir =
        find_opt(argc, argv, "--fontdir") ? find_opt(argc, argv, "--fontdir")
                                          : env_or("BAKELABEL_FONTS", resource_dir("fonts"));
    Fonts *fonts = load_fonts(fontdir);
    char buf[65536];
    fonts_list_json(fonts, buf, sizeof(buf));
    printf("%s\n", buf);
    fonts_free(fonts);
    return 0;
}

static void usage(void) {
    fprintf(stderr,
            "bakelabel <commando>\n"
            "  validate <product.json>\n"
            "  render   <product.json> --template <id> [opties]\n"
            "  print    <product.json> --template <id> --printer <naam> [opties]\n"
            "  printers\n"
            "  templates [--templatedir D]\n"
            "  fonts list [--fontdir D]\n"
            "opties: --model QL-700 --length-mm N --templatedir D --fontdir D\n"
            "        --count N --out f.png --raw f.bin --force --dry-run --no-cut\n");
}

int main(int argc, char **argv) {
    if (argc < 2) {
        usage();
        return 2;
    }
    if (strcmp(argv[1], "validate") == 0) return cmd_validate(argc, argv);
    if (strcmp(argv[1], "render") == 0) return cmd_render(argc, argv);
    if (strcmp(argv[1], "print") == 0) return cmd_print(argc, argv);
    if (strcmp(argv[1], "printers") == 0) return cmd_printers();
    if (strcmp(argv[1], "templates") == 0) return cmd_templates(argc, argv);
    if (strcmp(argv[1], "fonts") == 0 && argc > 2 &&
        strcmp(argv[2], "list") == 0)
        return cmd_fonts(argc, argv);
    usage();
    return 2;
}
