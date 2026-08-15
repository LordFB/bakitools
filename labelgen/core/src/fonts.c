#include "font.h"

#include "common.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#ifdef _WIN32
#include <windows.h>
#else
#include <dirent.h>
#endif

#define STB_TRUETYPE_IMPLEMENTATION
#include "stb_truetype.h"

static void face_from_filename(FontFace *face, const char *fname) {
    const char *base;
    const char *dash;
    char name[128];
    char *ext;
    strncpy(name, fname, sizeof(name) - 1);
    name[sizeof(name) - 1] = 0;
    base = strrchr(name, '/');
    if (!base) base = strrchr(name, '\\');
    if (base) base++;
    else base = name;
    ext = strrchr(base, '.');
    if (ext) *ext = 0;
    dash = strrchr(base, '-');
    if (dash && dash != base) {
        size_t fl = (size_t)(dash - base);
        if (fl >= sizeof(face->family)) fl = sizeof(face->family) - 1;
        memcpy(face->family, base, fl);
        face->family[fl] = 0;
        snprintf(face->weight, sizeof(face->weight), "%s", dash + 1);
    } else {
        snprintf(face->family, sizeof(face->family), "%s", base);
        snprintf(face->weight, sizeof(face->weight), "Regular");
    }
    face->is_bold = str_ci_eq(face->weight, "Bold") ||
                    str_ci_eq(face->weight, "BoldItalic") ||
                    str_ci_eq(face->weight, "Black") ||
                    str_ci_eq(face->weight, "Heavy") ||
                    str_ci_eq(face->weight, "Extrabold") ||
                    str_ci_eq(face->weight, "ExtraBold");
}

static int font_ok(stbtt_fontinfo *info, const unsigned char *data) {
    return stbtt_InitFont(info, data, 0) != 0;
}

static FontFace *fonts_add_face(Fonts *f, unsigned char *data, int size,
                                const char *family, const char *weight,
                                int is_bold) {
    FontFace *face;
    if (f->n_faces >= f->cap_faces) {
        f->cap_faces = f->cap_faces ? f->cap_faces * 2 : 8;
        f->faces = realloc(f->faces, (size_t)f->cap_faces * sizeof(FontFace));
    }
    face = &f->faces[f->n_faces++];
    memset(face, 0, sizeof(*face));
    face->data = data;
    face->data_size = size;
    face->info = xmalloc(sizeof(stbtt_fontinfo));
    if (family && *family)
        snprintf(face->family, sizeof(face->family), "%s", family);
    if (weight && *weight)
        snprintf(face->weight, sizeof(face->weight), "%s", weight);
    face->is_bold = is_bold;
    if (!font_ok(face->info, data)) {
        free(face->info);
        face->info = NULL;
        return NULL;
    }
    return face;
}

int fonts_load_mem(Fonts *f, const void *data, int size, const char *family,
                   const char *weight) {
    unsigned char *copy = xmalloc((size_t)size);
    memcpy(copy, data, (size_t)size);
    {
        FontFace *face =
            fonts_add_face(f, copy, size, family, weight,
                           weight && str_ci_eq(weight, "Bold"));
        return face ? 1 : 0;
    }
}

int fonts_load_dir(Fonts *f, const char *dir) {
    if (!dir || !*dir) return 0;
#ifdef _WIN32
    {
        char pattern[1024];
        WIN32_FIND_DATAA fd;
        HANDLE h;
        snprintf(pattern, sizeof(pattern), "%s\\*.ttf", dir);
        h = FindFirstFileA(pattern, &fd);
        if (h == INVALID_HANDLE_VALUE) return 0;
        do {
            char full[1024];
            FILE *fp;
            long len;
            unsigned char *data;
            FontFace *face;
            if (fd.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) continue;
            snprintf(full, sizeof(full), "%s\\%s", dir, fd.cFileName);
            fp = fopen(full, "rb");
            if (!fp) continue;
            fseek(fp, 0, SEEK_END);
            len = ftell(fp);
            fseek(fp, 0, SEEK_SET);
            data = xmalloc((size_t)len);
            if (fread(data, 1, (size_t)len, fp) != (size_t)len) {
                free(data);
                fclose(fp);
                continue;
            }
            fclose(fp);
            face = fonts_add_face(f, data, (int)len, "", "", 0);
            if (face) {
                char tmp[1024];
                snprintf(tmp, sizeof(tmp), "%s", fd.cFileName);
                face_from_filename(face, tmp);
            }
        } while (FindNextFileA(h, &fd));
        FindClose(h);
    }
#else
    {
        DIR *d = opendir(dir);
        struct dirent *e;
        if (!d) return 0;
        while ((e = readdir(d)) != NULL) {
            size_t n = strlen(e->d_name);
            if (n < 5 || strcmp(e->d_name + n - 4, ".ttf") != 0) continue;
            {
                char full[1024];
                FILE *fp;
                long len;
                unsigned char *data;
                FontFace *face;
                snprintf(full, sizeof(full), "%s/%s", dir, e->d_name);
                fp = fopen(full, "rb");
                if (!fp) continue;
                fseek(fp, 0, SEEK_END);
                len = ftell(fp);
                fseek(fp, 0, SEEK_SET);
                data = xmalloc((size_t)len);
                if (fread(data, 1, (size_t)len, fp) != (size_t)len) {
                    free(data);
                    fclose(fp);
                    continue;
                }
                fclose(fp);
                face = fonts_add_face(f, data, (int)len, "", "", 0);
                if (face) {
                    char tmp[1024];
                    snprintf(tmp, sizeof(tmp), "%s", e->d_name);
                    face_from_filename(face, tmp);
                }
            }
        }
        closedir(d);
    }
#endif
    return f->n_faces;
}

FontFace *fonts_face(Fonts *f, const char *family, int bold) {
    FontFace *exact = NULL;
    FontFace *family_any = NULL;
    int i;
    for (i = 0; i < f->n_faces; i++) {
        FontFace *face = &f->faces[i];
        if (!face->info) continue;
        if (str_ci_eq(face->family, family)) {
            if (!family_any) family_any = face;
            if (face->is_bold == bold) {
                exact = face;
                break;
            }
        }
    }
    if (exact) return exact;
    if (family_any) return family_any;
    for (i = 0; i < f->n_faces; i++)
        if (f->faces[i].info) return &f->faces[i];
    return NULL;
}

FontFace *fonts_any(Fonts *f) {
    int i;
    for (i = 0; i < f->n_faces; i++)
        if (f->faces[i].info) return &f->faces[i];
    return NULL;
}

int fonts_count(Fonts *f) { return f->n_faces; }

void fonts_list_json(Fonts *f, char *out, size_t outsz) {
    size_t used = 0;
    int i;
    used += (size_t)snprintf(out + used, outsz - used, "[");
    for (i = 0; i < f->n_faces; i++) {
        FontFace *face = &f->faces[i];
        if (!face->info) continue;
        if (used > 1)
            used += (size_t)snprintf(out + used, outsz - used, ",");
        used += (size_t)snprintf(out + used, outsz - used,
                                 "{\"family\":\"%s\",\"weight\":\"%s\","
                                 "\"bold\":%s}",
                                 face->family, face->weight,
                                 face->is_bold ? "true" : "false");
    }
    snprintf(out + used, outsz - used, "]");
}

Fonts *fonts_new(void) {
    Fonts *f = xcalloc(1, sizeof(Fonts));
    return f;
}

void fonts_free(Fonts *f) {
    int i;
    if (!f) return;
    for (i = 0; i < f->n_faces; i++) {
        free(f->faces[i].info);
        free(f->faces[i].data);
    }
    free(f->faces);
    free(f);
}
