#include "layout.h"
#include "device.h"
#include "render.h"

#include "common.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static int mm_to_px(double mm) {
    return (int)(mm * BAKELABEL_DOTS_PER_MM + 0.5);
}

static int pt_to_px(double pt) {
    return (int)(pt * (double)BAKELABEL_DPI / 72.0 + 0.5);
}

static int align_of(const char *s, int dflt) {
    if (!s) return dflt;
    if (str_ci_eq(s, "center") || str_ci_eq(s, "middle")) return 1;
    if (str_ci_eq(s, "right")) return 2;
    if (str_ci_eq(s, "left")) return 0;
    return dflt;
}

static void draw_bitmap(Surface *surf, const unsigned char *src, int sw, int sh,
                        int x, int y, int w, int h) {
    int dx, dy;
    if (!src || sw <= 0 || sh <= 0 || w <= 0 || h <= 0) return;
    for (dy = 0; dy < h; dy++) {
        int sy = (int)((long long)dy * sh / h);
        for (dx = 0; dx < w; dx++) {
            int sx = (int)((long long)dx * sw / w);
            unsigned char lum = src[(size_t)sy * (size_t)sw + (size_t)sx];
            if (lum < 128) surface_ink_at(surf, x + dx, y + dy, 255);
        }
    }
}

static const QlLabel *resolve_label(const Jv *media, const QlModel *model,
                                    double length_mm, int *printable_w,
                                    int *printable_h) {
    static QlLabel synth;
    const char *size_id = jv_get_str(media, "size", "");
    const QlLabel *lbl = NULL;
    int dev_w = model->bytes_per_row * 8;
    double w_mm = jv_get_num(media, "width_mm", 0);
    double h_mm = jv_get_num(media, "height_mm", 0);

    if (*size_id) lbl = device_label_find(size_id);
    if (lbl) {
        *printable_w = lbl->dots_print_w;
        if (lbl->die_cut == 1)
            *printable_h = lbl->dots_print_h;
        else {
            double len = length_mm > 0 ? length_mm
                                       : jv_get_num(media, "length_mm", 30.0);
            *printable_h = mm_to_px(len);
        }
        return lbl;
    }

    if (w_mm <= 0) w_mm = 62.0;
    memset(&synth, 0, sizeof(synth));
    synth.die_cut = h_mm > 0 ? 1 : 0;
    synth.tape_w = (int)w_mm;
    synth.tape_h = h_mm > 0 ? (int)h_mm : 0;
    *printable_w = mm_to_px(w_mm);
    if (synth.die_cut) {
        *printable_h = mm_to_px(h_mm);
        synth.dots_print_w = *printable_w;
        synth.dots_print_h = *printable_h;
        synth.offset_r = (*printable_w >= dev_w) ? 0 : (dev_w - *printable_w) / 2;
        synth.feed_margin = 0;
    } else {
        double len = length_mm > 0 ? length_mm : jv_get_num(media, "length_mm", 30.0);
        if (h_mm > 0) len = h_mm;
        *printable_h = mm_to_px(len);
        synth.dots_print_w = *printable_w;
        synth.dots_print_h = *printable_h;
        synth.offset_r = (*printable_w >= dev_w) ? 0 : (dev_w - *printable_w) / 2;
        synth.feed_margin = 35;
    }
    return &synth;
}

static void draw_element(Fonts *fonts, Surface *surf, const LabelDoc *doc,
                         const Jv *el, const char *font_override, int *overflow) {
    const char *type = jv_get_str(el, "type", "text");
    const char *field = jv_get_str(el, "field", "");
    double x = jv_get_num(el, "x", 0);
    double y = jv_get_num(el, "y", 0);
    double w = jv_get_num(el, "w", 0);
    double h = jv_get_num(el, "h", 0);
    const char *font = font_override && *font_override
                           ? font_override
                           : jv_get_str(el, "font", "");
    double size_pt = jv_get_num(el, "size", 8);
    int bold = jv_get_bool(el, "bold", 0);
    int align = align_of(jv_get_str(el, "align", ""), 0);
    int valign = align_of(jv_get_str(el, "valign", ""), 0);
    int shrink = jv_get_bool(el, "shrink", 0);
    const char *format = jv_get_str(el, "format", "ean13");
    double thick_mm = jv_get_num(el, "thickness", 0.2);
    int bx = mm_to_px(x);
    int by = mm_to_px(y);
    int bw = mm_to_px(w);
    int bh = mm_to_px(h);
    int o = 0;

    if (bw <= 0) bw = surf->w - bx;
    if (bh <= 0) bh = surf->h - by;

    if (str_ci_eq(type, "text") || str_ci_eq(type, "price")) {
        TextOpt opt;
        Seg *segs = NULL;
        int nsegs = 0;
        char *plain = NULL;
        memset(&opt, 0, sizeof(opt));
        opt.font = font[0] ? font : NULL;
        opt.size_px = pt_to_px(size_pt);
        opt.bold = bold;
        opt.align = align;
        opt.valign = valign;
        opt.shrink = shrink;
        opt.min_size_px = 4;
        if (field[0]) segs = label_rich_field(doc, field, &nsegs);
        if (segs && nsegs > 0) {
            opt.segs = segs;
            opt.nsegs = nsegs;
        } else {
            if (segs) {
                free(segs);
                segs = NULL;
            }
            if (field[0]) plain = label_plain_field(doc, field);
            if (!plain || !*plain) {
                free(plain);
                return;
            }
            opt.text = plain;
        }
        o = render_text(fonts, surf, bx, by, bw, bh, &opt);
        free(segs);
        free(plain);
        if (o) (*overflow)++;
    } else if (str_ci_eq(type, "barcode")) {
        char *data = field[0] ? label_plain_field(doc, field) : NULL;
        if (!data || !*data) {
            free(data);
            return;
        }
        o = render_barcode(surf, data, format, bx, by, bw, bh,
                           align_of(jv_get_str(el, "align", ""), 1));
        free(data);
        if (o) (*overflow)++;
    } else if (str_ci_eq(type, "qr")) {
        char *data = field[0] ? label_plain_field(doc, field) : NULL;
        if (!data || !*data) {
            free(data);
            return;
        }
        o = render_qr(surf, data, bx, by, bw, bh,
                      align_of(jv_get_str(el, "align", ""), 1));
        free(data);
    } else if (str_ci_eq(type, "hline")) {
        int thick = mm_to_px(thick_mm);
        if (thick < 1) thick = 1;
        surface_fill_rect(surf, bx, by, bw, thick);
    } else if (str_ci_eq(type, "bitmap")) {
        const char *encoded = jv_get_str(el, "data", "");
        int sw = (int)jv_get_num(el, "bitmap_width", 0);
        int sh = (int)jv_get_num(el, "bitmap_height", 0);
        int data_len = 0;
        unsigned char *pixels = base64_decode(encoded, &data_len);
        if (pixels && sw > 0 && sh > 0 && data_len >= sw * sh)
            draw_bitmap(surf, pixels, sw, sh, bx, by, bw, bh);
        free(pixels);
    } else if (str_ci_eq(type, "nutrition")) {
        char buf[512];
        int pos = 0;
        char val[48];
        TextOpt opt;
        if (!doc->has_nutrition) return;
        pos += snprintf(buf + pos, sizeof(buf) - (size_t)pos,
                        "Voedingswaarde per 100 g");
        /* Art. 32 / bijlage XV eisen zowel kJ als kcal. kJ wordt afgeleid
           (1 kcal = 4,184 kJ) zodat de twee waarden nooit uit de pas lopen. */
        {
            char kj[48];
            fmt_nl_decimal(kj, sizeof(kj), doc->nut[0] * 4.184, 0);
            fmt_nl_decimal(val, sizeof(val), doc->nut[0], 0);
            pos += snprintf(buf + pos, sizeof(buf) - (size_t)pos,
                            "\nEnergie %s kJ / %s kcal", kj, val);
        }
        fmt_nl_decimal(val, sizeof(val), doc->nut[1], 1);
        pos += snprintf(buf + pos, sizeof(buf) - (size_t)pos, "\nVet %s g", val);
        fmt_nl_decimal(val, sizeof(val), doc->nut[2], 1);
        pos += snprintf(buf + pos, sizeof(buf) - (size_t)pos,
                        "\nwaarvan verzadigd %s g", val);
        fmt_nl_decimal(val, sizeof(val), doc->nut[3], 1);
        pos += snprintf(buf + pos, sizeof(buf) - (size_t)pos,
                        "\nKoolhydraten %s g", val);
        fmt_nl_decimal(val, sizeof(val), doc->nut[4], 1);
        pos += snprintf(buf + pos, sizeof(buf) - (size_t)pos,
                        "\nwaarvan suikers %s g", val);
        fmt_nl_decimal(val, sizeof(val), doc->nut[5], 1);
        pos += snprintf(buf + pos, sizeof(buf) - (size_t)pos, "\nEiwit %s g",
                        val);
        fmt_nl_decimal(val, sizeof(val), doc->nut[6], 1);
        pos += snprintf(buf + pos, sizeof(buf) - (size_t)pos, "\nZout %s g",
                        val);
        memset(&opt, 0, sizeof(opt));
        opt.text = buf;
        opt.font = font[0] ? font : NULL;
        opt.size_px = pt_to_px(size_pt);
        opt.bold = bold;
        opt.align = align;
        opt.valign = valign;
        opt.min_size_px = 4;
        o = render_text(fonts, surf, bx, by, bw, bh, &opt);
        if (o) (*overflow)++;
    }
}

RenderResult *render_job(const char *product_json, const char *template_json,
                         const char *model_id, double length_mm, Fonts *fonts,
                         const char *font_override, int want_png,
                         int want_raster, int cut) {
    RenderResult *r = xcalloc(1, sizeof(RenderResult));
    Jv *prod = jv_parse(product_json);
    Jv *tpl = template_json ? jv_parse(template_json) : NULL;
    LabelDoc *doc = NULL;
    const QlModel *model;
    const QlLabel *lbl;
    Jv *media;
    Jv *elements;
    const Jv *el;
    int printable_w = 0, printable_h = 0;
    Surface *surf = NULL;
    int overflow = 0;

    if (!prod) {
        r->issues = jv_obj();
        jv_obj_set(r->issues, "errors", jv_arr());
        jv_obj_set(r->issues, "warnings", jv_arr());
        jv_arr_push(jv_obj_get(r->issues, "errors"),
                    jv_str("Ongeldige product-JSON"));
        return r;
    }
    doc = label_parse(prod);
    r->issues = label_issues(doc);

    model = device_model_find(model_id);
    if (!model) model = device_model_default();
    media = tpl ? jv_obj_get(tpl, "media") : NULL;
    if (!media) media = jv_obj_get(prod, "media");
    lbl = resolve_label(media, model, length_mm, &printable_w, &printable_h);

    r->model = model->id;
    r->label_size = lbl->id ? lbl->id : "";
    r->width = printable_w;
    r->height = printable_h;
    r->width_mm = (int)((double)printable_w / BAKELABEL_DOTS_PER_MM + 0.5);
    r->height_mm = (int)((double)printable_h / BAKELABEL_DOTS_PER_MM + 0.5);

    surf = surface_new(printable_w, printable_h);
    if (tpl) {
        elements = jv_obj_get(tpl, "elements");
        if (elements && elements->type == JV_ARR) {
            for (el = elements->child; el; el = el->next) {
                draw_element(fonts, surf, doc, el, font_override, &overflow);
            }
        }
    }
    surface_threshold(surf);
    {
        int i;
        int pixels = printable_w * printable_h;
        for (i = 0; i < pixels; i++)
            if (surf->px[i] < 128) r->ink_dots++;
    }
    r->overflow_count = overflow;
    if (overflow > 0) {
        char msg[256];
        snprintf(msg, sizeof(msg),
                 "%d element(en) passen niet binnen het label; verklein de tekst",
                 overflow);
        jv_arr_push(jv_obj_get(r->issues, "warnings"), jv_str(msg));
    }

    if (want_png) {
        int plen = 0;
        unsigned char *png = surface_png_mem(surf, &plen);
        if (png) {
            r->png_base64 = base64_encode(png, plen);
            free(png);
        }
    }
    if (want_raster) {
        device_raster_encode(model, lbl, surf->px, printable_w, printable_h,
                             cut, &r->raster, &r->raster_len);
    }
    surface_free(surf);
    label_free(doc);
    jv_free(prod);
    jv_free(tpl);
    return r;
}

int render_result_has_errors(const RenderResult *r) {
    const Jv *e = jv_obj_get(r->issues, "errors");
    return jv_array_len(e) > 0;
}

void render_result_free(RenderResult *r) {
    if (!r) return;
    jv_free(r->issues);
    free(r->raster);
    free(r->png_base64);
    free(r);
}
