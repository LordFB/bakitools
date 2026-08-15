#include "label.h"

#include "common.h"

#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static const struct {
    const char *id;
    const char *nl;
} ALLERGENS[BAKELABEL_N_ALLERGENS] = {
    {"gluten", "gluten"},
    {"crustaceans", "schaaldieren"},
    {"eggs", "eieren"},
    {"fish", "vis"},
    {"peanuts", "pinda's"},
    {"soy", "soja"},
    {"milk", "melk"},
    {"nuts", "noten"},
    {"celery", "selderij"},
    {"mustard", "mosterd"},
    {"sesame", "sesam"},
    {"sulphites", "sulfiet"},
    {"lupin", "lupine"},
    {"molluscs", "weekdieren"},
};

int allergen_index_by_id(const char *id) {
    int i;
    if (!id) return -1;
    for (i = 0; i < BAKELABEL_N_ALLERGENS; i++) {
        if (str_ci_eq(ALLERGENS[i].id, id)) return i;
    }
    return -1;
}

const char *allergen_id(int idx) {
    if (idx < 0 || idx >= BAKELABEL_N_ALLERGENS) return NULL;
    return ALLERGENS[idx].id;
}

const char *allergen_nl(int idx) {
    if (idx < 0 || idx >= BAKELABEL_N_ALLERGENS) return NULL;
    return ALLERGENS[idx].nl;
}

const char *allergen_nl_label(void) {
    return "gluten, schaaldieren, eieren, vis, pinda's, soja, melk, noten, "
           "selderij, mosterd, sesam, sulfiet, lupine, weekdieren";
}

typedef struct { int y, m, d; } YMD;

static int parse_iso_date(const char *s, YMD *out) {
    int y, m, d;
    if (!s) return 0;
    if (sscanf(s, "%d-%d-%d", &y, &m, &d) != 3) return 0;
    if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return 0;
    out->y = y;
    out->m = m;
    out->d = d;
    return 1;
}

static long ymd_to_jdn(YMD t) {
    long a = (14 - t.m) / 12;
    long y = t.y + 4800 - a;
    long m = t.m + 12 * a - 3;
    return t.d + (153 * m + 2) / 5 + 365 * y + y / 4 - y / 100 + y / 400 - 32045;
}

static YMD jdn_to_ymd(long j) {
    YMD t;
    long a = j + 32044;
    long b = (4 * a + 3) / 146097;
    long c = a - 146097 * b / 4;
    long dd = (4 * c + 3) / 1461;
    long e = c - 1461 * dd / 4;
    long m = (5 * e + 2) / 153;
    t.d = (int)(e - (153 * m + 2) / 5 + 1);
    t.m = (int)(m + 3 - 12 * (m / 10));
    t.y = (int)(100 * b + dd - 4800 + m / 10);
    return t;
}

static char *add_days_iso(const char *iso, int days) {
    YMD t;
    long j;
    char buf[16];
    if (!parse_iso_date(iso, &t)) return NULL;
    j = ymd_to_jdn(t) + days;
    t = jdn_to_ymd(j);
    snprintf(buf, sizeof(buf), "%04d-%02d-%02d", t.y, t.m, t.d);
    return xstrdup(buf);
}

static char *fmt_date_nl(const char *iso) {
    YMD t;
    char buf[16];
    if (!parse_iso_date(iso, &t)) return xstrdup("");
    snprintf(buf, sizeof(buf), "%02d-%02d-%04d", t.d, t.m, t.y);
    return xstrdup(buf);
}

static char *dup_trim(const char *s) {
    const char *p;
    size_t n;
    if (!s) return xstrdup("");
    while (*s == ' ' || *s == '\t' || *s == '\r' || *s == '\n') s++;
    n = strlen(s);
    while (n > 0 && (s[n - 1] == ' ' || s[n - 1] == '\t' || s[n - 1] == '\r' ||
                     s[n - 1] == '\n'))
        n--;
    p = s;
    return xstrndup(p, n);
}

LabelDoc *label_parse(const Jv *root) {
    LabelDoc *doc = xcalloc(1, sizeof(LabelDoc));
    const Jv *p = jv_obj_get(root, "product");
    const Jv *ing = jv_obj_get(root, "ingredients");
    const Jv *op = jv_obj_get(root, "operator");
    const Jv *mc = jv_obj_get(root, "allergens_may_contain");
    const Jv *nut = jv_obj_get(root, "nutrition");
    const Jv *c;
    int i;

    doc->name = dup_trim(jv_get_str(p, "name", ""));
    doc->description = dup_trim(jv_get_str(p, "description", ""));
    doc->category = dup_trim(jv_get_str(p, "category", ""));
    doc->net_weight_g = jv_get_num(p, "net_weight_g", 0);
    doc->count = jv_get_int(p, "count", 1);
    if (doc->count < 1) doc->count = 1;
    doc->price_eur = jv_get_num(p, "price_eur", 0);
    doc->has_price = doc->price_eur > 0;
    doc->price_per_kg_eur = jv_get_num(p, "price_per_kg_eur", 0);
    doc->has_price_per_kg = doc->price_per_kg_eur > 0;
    doc->barcode = dup_trim(jv_get_str(p, "barcode", ""));
    doc->lot = dup_trim(jv_get_str(p, "lot", ""));
    doc->produced_on = dup_trim(jv_get_str(p, "produced_on", ""));
    {
        const char *bb = jv_get_str(p, "best_before", "");
        if (*bb) {
            doc->best_before = add_days_iso(bb, 0);
        } else if (doc->produced_on[0]) {
            int shelf = jv_get_int(p, "shelf_life_days", 0);
            doc->best_before = add_days_iso(doc->produced_on, shelf);
        } else {
            doc->best_before = xstrdup("");
        }
    }
    {
        const char *dt = jv_get_str(p, "date_type", "THT");
        doc->date_type = xstrdup(str_ci_eq(dt, "TGT") ? "TGT" : "THT");
    }
    doc->storage = dup_trim(jv_get_str(p, "storage", ""));
    doc->operator_name = dup_trim(jv_get_str(op, "name", ""));
    doc->operator_street = dup_trim(jv_get_str(op, "street", ""));
    doc->operator_postal = dup_trim(jv_get_str(op, "postal_code", ""));
    doc->operator_city = dup_trim(jv_get_str(op, "city", ""));
    doc->operator_phone = dup_trim(jv_get_str(op, "phone", ""));
    doc->origin = dup_trim(jv_get_str(root, "origin", ""));

    if (ing && ing->type == JV_ARR) {
        doc->n_ingredients = jv_array_len(ing);
        doc->ing_names = xcalloc((size_t)doc->n_ingredients, sizeof(char *));
        doc->ing_allergen = xcalloc((size_t)doc->n_ingredients, sizeof(int));
        i = 0;
        for (c = ing->child; c; c = c->next) {
            const char *nm = jv_get_str(c, "name", "");
            doc->ing_names[i] = dup_trim(nm);
            {
                const char *al = jv_get_str(c, "allergen", "");
                int idx = allergen_index_by_id(al);
                doc->ing_allergen[i] = idx;
                if (idx >= 0) doc->present[idx] = 1;
            }
            i++;
        }
    }

    if (mc && mc->type == JV_ARR) {
        for (c = mc->child; c; c = c->next) {
            const char *al = jv_as_str(c, "");
            int idx = allergen_index_by_id(al);
            if (idx >= 0) doc->may_contain[idx] = 1;
        }
    }

    if (nut && nut->type == JV_OBJ) {
        int any = 0;
        double v[7];
        v[0] = jv_get_num(nut, "energy_kcal", 0);
        v[1] = jv_get_num(nut, "fat_g", 0);
        v[2] = jv_get_num(nut, "satfat_g", 0);
        v[3] = jv_get_num(nut, "carbs_g", 0);
        v[4] = jv_get_num(nut, "sugars_g", 0);
        v[5] = jv_get_num(nut, "protein_g", 0);
        v[6] = jv_get_num(nut, "salt_g", 0);
        for (i = 0; i < 7; i++)
            if (v[i] > 0) any = 1;
        if (any) {
            doc->has_nutrition = 1;
            for (i = 0; i < 7; i++) doc->nut[i] = v[i];
        }
    }

    return doc;
}

void label_free(LabelDoc *doc) {
    int i;
    if (!doc) return;
    free(doc->name);
    free(doc->description);
    free(doc->category);
    free(doc->barcode);
    free(doc->lot);
    free(doc->produced_on);
    free(doc->best_before);
    free(doc->date_type);
    free(doc->storage);
    free(doc->operator_name);
    free(doc->operator_street);
    free(doc->operator_postal);
    free(doc->operator_city);
    free(doc->operator_phone);
    free(doc->origin);
    for (i = 0; i < doc->n_ingredients; i++) free(doc->ing_names[i]);
    free(doc->ing_names);
    free(doc->ing_allergen);
    free(doc);
}

static void add_issue(Jv *arr, const char *fmt, ...) {
    char buf[512];
    va_list ap;
    va_start(ap, fmt);
    vsnprintf(buf, sizeof(buf), fmt, ap);
    va_end(ap);
    jv_arr_push(arr, jv_str(buf));
}

Jv *label_issues(const LabelDoc *doc) {
    Jv *issues = jv_obj();
    Jv *errors = jv_arr();
    Jv *warnings = jv_arr();

    if (str_is_empty(doc->name))
        add_issue(errors, "Productnaam ontbreekt (Verordening 1169/2011 art. 17)");
    if (doc->n_ingredients == 0)
        add_issue(errors, "Ingrediëntenlijst ontbreekt (Verordening 1169/2011 art. 18)");
    if (doc->net_weight_g <= 0)
        add_issue(errors, "Nettohoeveelheid ontbreekt (Verordening 1169/2011 art. 23)");
    if (str_is_empty(doc->best_before))
        add_issue(errors, "THT/TGT-datum ontbreekt (Verordening 1169/2011 art. 24)");
    if (str_is_empty(doc->storage))
        add_issue(errors, "Bewaarvoorschriften ontbreken (Verordening 1169/2011 art. 25)");
    if (str_is_empty(doc->operator_name))
        add_issue(errors, "Naam van de levensmiddelenexploitant ontbreekt (art. 26)");
    if (str_is_empty(doc->operator_street) && str_is_empty(doc->operator_city))
        add_issue(errors, "Adres van de levensmiddelenexploitant ontbreekt (art. 26)");

    if (!doc->has_price)
        add_issue(warnings, "Prijs per stuk ontbreekt (Besluit prijsaanduiding)");
    if (!doc->has_price_per_kg)
        add_issue(warnings, "Prijs per kg ontbreekt (Besluit prijsaanduiding)");
    if (str_is_empty(doc->lot))
        add_issue(warnings, "Partij/lotnummer ontbreekt (Verordening 178/2002, herleidbaarheid)");
    if (str_is_empty(doc->origin))
        add_issue(warnings, "Herkomstland niet vermeld (kan misleiden, art. 26 lid 2)");
    if (!doc->has_nutrition)
        add_issue(warnings, "Voedingswaarden ontbreken (vrijgesteld voor ambachtelijke bakkers, bijlage V)");
    if (doc->n_ingredients > 0) {
        int i, has_al = 0;
        for (i = 0; i < BAKELABEL_N_ALLERGENS; i++)
            if (doc->present[i]) has_al = 1;
        if (!has_al)
            add_issue(warnings, "Geen van de 14 wettelijke allergenen aangewezen in de ingrediënten");
    }

    jv_obj_set(issues, "errors", errors);
    jv_obj_set(issues, "warnings", warnings);
    return issues;
}

static void seg_push(Seg **segs, int *n, int *cap, const char *text, int bold,
                     int underline) {
    if (*n + 1 > *cap) {
        *cap = *cap ? *cap * 2 : 8;
        *segs = realloc(*segs, (size_t)*cap * sizeof(Seg));
    }
    (*segs)[*n].text = text;
    (*segs)[*n].bold = bold;
    (*segs)[*n].underline = underline;
    (*n)++;
}

static char *build_ingredients_plain(const LabelDoc *doc) {
    size_t cap = 128, len = 0;
    char *out = xmalloc(cap);
    int i;
    const char *pfx = "Ingredi\xC3\xABnten: ";
    size_t pl = strlen(pfx);
    memcpy(out, pfx, pl);
    len = pl;
    for (i = 0; i < doc->n_ingredients; i++) {
        size_t nl = strlen(doc->ing_names[i]);
        if (i > 0) {
            if (len + 2 >= cap) {
                cap *= 2;
                out = realloc(out, cap);
            }
            out[len++] = ',';
            out[len++] = ' ';
        }
        if (len + nl + 1 >= cap) {
            cap = (len + nl + 1) * 2;
            out = realloc(out, cap);
        }
        memcpy(out + len, doc->ing_names[i], nl);
        len += nl;
    }
    out[len] = 0;
    return out;
}

static char *build_present_plain(const LabelDoc *doc) {
    size_t cap = 64, len = 0;
    char *out = xmalloc(cap);
    int i, any = 0;
    for (i = 0; i < BAKELABEL_N_ALLERGENS; i++) {
        if (!doc->present[i]) continue;
        {
            const char *nm = allergen_nl(i);
            size_t nl = strlen(nm);
            if (any) {
                if (len + 2 >= cap) {
                    cap *= 2;
                    out = realloc(out, cap);
                }
                out[len++] = ',';
                out[len++] = ' ';
            }
            if (len + nl + 1 >= cap) {
                cap = (len + nl + 1) * 2;
                out = realloc(out, cap);
            }
            memcpy(out + len, nm, nl);
            len += nl;
            any = 1;
        }
    }
    if (!any) {
        const char *none = "geen van de wettelijke allergenen";
        memcpy(out, none, strlen(none));
        len = strlen(none);
    }
    out[len] = 0;
    return out;
}

char *label_plain_field(const LabelDoc *doc, const char *field) {
    char buf[256];
    char tmp[128];

    if (strcmp(field, "product.name") == 0) return xstrdup(doc->name);
    if (strcmp(field, "product.description") == 0)
        return xstrdup(doc->description);
    if (strcmp(field, "product.category") == 0) return xstrdup(doc->category);
    if (strcmp(field, "weight.net") == 0) {
        snprintf(buf, sizeof(buf), "%.0f g", doc->net_weight_g);
        return xstrdup(buf);
    }
    if (strcmp(field, "weight.net_label") == 0) {
        snprintf(buf, sizeof(buf), "Netto %.0f g", doc->net_weight_g);
        return xstrdup(buf);
    }
    if (strcmp(field, "count.stuks") == 0) {
        snprintf(buf, sizeof(buf), "%d stuks", doc->count);
        return xstrdup(buf);
    }
    if (strcmp(field, "price.eur") == 0) {
        fmt_nl_price(buf, sizeof(buf), doc->price_eur);
        return xstrdup(buf);
    }
    if (strcmp(field, "price.per_kg") == 0) {
        fmt_nl_price(tmp, sizeof(tmp), doc->price_per_kg_eur);
        snprintf(buf, sizeof(buf), "%s / kg", tmp);
        return xstrdup(buf);
    }
    if (strcmp(field, "price.per_100g") == 0) {
        fmt_nl_price(tmp, sizeof(tmp), doc->price_per_kg_eur / 10.0);
        snprintf(buf, sizeof(buf), "%s / 100 g", tmp);
        return xstrdup(buf);
    }
    if (strcmp(field, "price.stuk") == 0) {
        if (doc->count == 1) {
            fmt_nl_price(tmp, sizeof(tmp), doc->price_eur);
            snprintf(buf, sizeof(buf), "%s / stuk", tmp);
        } else {
            double per = doc->price_eur / (double)doc->count;
            fmt_nl_price(tmp, sizeof(tmp), per);
            snprintf(buf, sizeof(buf), "%s / stuk", tmp);
        }
        return xstrdup(buf);
    }
    if (strcmp(field, "dates.best_before") == 0) {
        char *d = fmt_date_nl(doc->best_before);
        if (str_ci_eq(doc->date_type, "TGT"))
            snprintf(buf, sizeof(buf),
                     "Te gebruiken tot: %s", d);
        else
            snprintf(buf, sizeof(buf),
                     "Ten minste houdbaar tot: %s", d);
        free(d);
        return xstrdup(buf);
    }
    if (strcmp(field, "dates.best_before_short") == 0) {
        char *d = fmt_date_nl(doc->best_before);
        if (str_ci_eq(doc->date_type, "TGT"))
            snprintf(buf, sizeof(buf), "TGT: %s", d);
        else
            snprintf(buf, sizeof(buf), "THT: %s", d);
        free(d);
        return xstrdup(buf);
    }
    if (strcmp(field, "dates.produced") == 0) {
        char *d = fmt_date_nl(doc->produced_on);
        snprintf(buf, sizeof(buf), "Verpakt op: %s", d);
        free(d);
        return xstrdup(buf);
    }
    if (strcmp(field, "ingredients.plain") == 0)
        return build_ingredients_plain(doc);
    if (strcmp(field, "operator.name") == 0) return xstrdup(doc->operator_name);
    if (strcmp(field, "operator.line") == 0) {
        int has_street = !str_is_empty(doc->operator_street);
        int has_city = !str_is_empty(doc->operator_city);
        snprintf(buf, sizeof(buf), "%s%s%s%s%s", doc->operator_street,
                 has_street && has_city ? ", " : "",
                 doc->operator_postal, (has_city && doc->operator_postal[0]) ? " " : "",
                 doc->operator_city);
        return xstrdup(buf);
    }
    if (strcmp(field, "operator.full") == 0) {
        char *line = label_plain_field(doc, "operator.line");
        if (line[0])
            snprintf(buf, sizeof(buf), "%s, %s", doc->operator_name, line);
        else
            snprintf(buf, sizeof(buf), "%s", doc->operator_name);
        free(line);
        return xstrdup(buf);
    }
    if (strcmp(field, "origin") == 0) {
        if (str_is_empty(doc->origin)) return xstrdup("");
        snprintf(buf, sizeof(buf), "Herkomst: %s", doc->origin);
        return xstrdup(buf);
    }
    if (strcmp(field, "origin.plain") == 0) return xstrdup(doc->origin);
    if (strcmp(field, "lot") == 0) {
        if (str_is_empty(doc->lot)) return xstrdup("");
        snprintf(buf, sizeof(buf), "Lot: %s", doc->lot);
        return xstrdup(buf);
    }
    if (strcmp(field, "storage") == 0) return xstrdup(doc->storage);
    if (strcmp(field, "storage.label") == 0) {
        if (str_is_empty(doc->storage)) return xstrdup("");
        snprintf(buf, sizeof(buf), "Bewaaradvies: %s", doc->storage);
        return xstrdup(buf);
    }
    if (strcmp(field, "barcode.raw") == 0) return xstrdup(doc->barcode);
    if (strcmp(field, "allergens.present_plain") == 0) {
        char *p = build_present_plain(doc);
        snprintf(buf, sizeof(buf), "Bevat: %s", p);
        free(p);
        return xstrdup(buf);
    }
    if (strcmp(field, "allergens.may_contain_plain") == 0) {
        size_t cap = 64, len = 0;
        char *out = xmalloc(cap);
        int i, any = 0;
        for (i = 0; i < BAKELABEL_N_ALLERGENS; i++) {
            if (!doc->may_contain[i]) continue;
            {
                const char *nm = allergen_nl(i);
                size_t nl = strlen(nm);
                if (any) {
                    if (len + 2 >= cap) {
                        cap *= 2;
                        out = realloc(out, cap);
                    }
                    out[len++] = ',';
                    out[len++] = ' ';
                }
                if (len + nl + 1 >= cap) {
                    cap = (len + nl + 1) * 2;
                    out = realloc(out, cap);
                }
                memcpy(out + len, nm, nl);
                len += nl;
                any = 1;
            }
        }
        if (any) {
            char *prefix = "Kan sporen bevatten van: ";
            size_t pl = strlen(prefix);
            char *final = xmalloc(pl + len + 1);
            memcpy(final, prefix, pl);
            memcpy(final + pl, out, len);
            final[pl + len] = 0;
            free(out);
            return final;
        }
        out[len] = 0;
        return out;
    }
    return NULL;
}

static void push_built(Seg **segs, int *n, int *cap, const char *text, int bold,
                       int underline) {
    seg_push(segs, n, cap, text, bold, underline);
}

Seg *label_rich_field(const LabelDoc *doc, const char *field, int *n) {
    Seg *segs = NULL;
    int cap = 0;
    int i;
    *n = 0;

    if (strcmp(field, "ingredients.formatted") == 0) {
        const char *prefix = "Ingredi\xC3\xAB""nten: ";
        push_built(&segs, n, &cap, prefix, 0, 0);
        for (i = 0; i < doc->n_ingredients; i++) {
            if (i > 0) push_built(&segs, n, &cap, ", ", 0, 0);
            push_built(&segs, n, &cap, doc->ing_names[i],
                       doc->ing_allergen[i] >= 0, doc->ing_allergen[i] >= 0);
        }
        return segs;
    }
    if (strcmp(field, "allergens.present") == 0) {
        const char *prefix = "Bevat: ";
        int any = 0;
        push_built(&segs, n, &cap, prefix, 1, 0);
        for (i = 0; i < BAKELABEL_N_ALLERGENS; i++) {
            if (!doc->present[i]) continue;
            if (any) push_built(&segs, n, &cap, ", ", 1, 0);
            push_built(&segs, n, &cap, allergen_nl(i), 1, 1);
            any = 1;
        }
        if (!any) push_built(&segs, n, &cap, "geen van de wettelijke allergenen", 0, 0);
        return segs;
    }
    if (strcmp(field, "allergens.present_short") == 0) {
        int any = 0;
        for (i = 0; i < BAKELABEL_N_ALLERGENS; i++) {
            if (!doc->present[i]) continue;
            if (any) push_built(&segs, n, &cap, ", ", 1, 0);
            push_built(&segs, n, &cap, allergen_nl(i), 1, 1);
            any = 1;
        }
        if (!any) push_built(&segs, n, &cap, "geen allergenen", 0, 0);
        return segs;
    }
    if (strcmp(field, "allergens.may_contain") == 0) {
        const char *prefix = "Kan sporen bevatten van: ";
        int any = 0;
        push_built(&segs, n, &cap, prefix, 0, 0);
        for (i = 0; i < BAKELABEL_N_ALLERGENS; i++) {
            if (!doc->may_contain[i]) continue;
            if (any) push_built(&segs, n, &cap, ", ", 0, 0);
            push_built(&segs, n, &cap, allergen_nl(i), 1, 1);
            any = 1;
        }
        if (!any) {
            *n = 0;
            free(segs);
            return NULL;
        }
        return segs;
    }
    if (strcmp(field, "allergens.staff") == 0) {
        push_built(&segs, n, &cap,
                   "Voor allergeneninformatie: vraag ons personeel", 0, 0);
        return segs;
    }
    return NULL;
}

void label_free_segs(Seg *segs, int n) {
    (void)n;
    free(segs);
}
