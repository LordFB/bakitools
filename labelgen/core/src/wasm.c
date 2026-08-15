#include "common.h"
#include "font.h"
#include "json.h"
#include "label.h"
#include "layout.h"

#include <stdlib.h>

#ifdef __EMSCRIPTEN__
#include <emscripten/emscripten.h>
#define KEEPALIVE EMSCRIPTEN_KEEPALIVE
#else
#define KEEPALIVE
#endif

static Fonts *g_fonts = NULL;

KEEPALIVE int label_font_load(const void *data, int size, const char *family,
                              const char *weight) {
    if (!g_fonts) g_fonts = fonts_new();
    return fonts_load_mem(g_fonts, data, size, family, weight);
}

KEEPALIVE void label_font_clear(void) {
    fonts_free(g_fonts);
    g_fonts = NULL;
}

KEEPALIVE const char *label_validate(const char *json) {
    Jv *root = jv_parse(json);
    if (!root) return xstrdup("{\"errors\":[\"Ongeldige product-JSON\"],\"warnings\":[]}");
    {
        LabelDoc *doc = label_parse(root);
        Jv *issues = label_issues(doc);
        char *dump = jv_dump(issues);
        jv_free(issues);
        label_free(doc);
        jv_free(root);
        return dump;
    }
}

KEEPALIVE const char *label_render(const char *product_json,
                                   const char *template_json,
                                   const char *model, double length_mm,
                                   const char *font_override, int want_png,
                                   int want_raster) {
    RenderResult *r = render_job(product_json, template_json, model, length_mm,
                                 g_fonts, font_override, want_png, want_raster,
                                 1);
    Jv *info = jv_obj();
    jv_obj_set(info, "width", jv_num((double)r->width));
    jv_obj_set(info, "height", jv_num((double)r->height));
    jv_obj_set(info, "width_mm", jv_num((double)r->width_mm));
    jv_obj_set(info, "height_mm", jv_num((double)r->height_mm));
    jv_obj_set(info, "model", jv_str(r->model));
    jv_obj_set(info, "label_size", jv_str(r->label_size));
    if (r->png_base64)
        jv_obj_set(info, "png_base64", jv_str(r->png_base64));
    if (want_raster && r->raster && r->raster_len > 0) {
        char *b64 = base64_encode(r->raster, r->raster_len);
        jv_obj_set(info, "raster_base64", jv_str(b64));
        free(b64);
    }
    {
        char *iss = jv_dump(r->issues);
        Jv *iss_jv = jv_parse(iss);
        free(iss);
        jv_obj_set(info, "issues", iss_jv);
    }
    {
        char *dump = jv_dump(info);
        jv_free(info);
        render_result_free(r);
        return dump;
    }
}
