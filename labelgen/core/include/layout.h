#ifndef BAKELABEL_LAYOUT_H
#define BAKELABEL_LAYOUT_H

#include "font.h"
#include "json.h"
#include "label.h"

#ifdef __cplusplus
extern "C" {
#endif

typedef struct {
    Jv *issues;
    int width;
    int height;
    int width_mm;
    int height_mm;
    const char *model;
    const char *label_size;
    unsigned char *raster;
    int raster_len;
    char *png_base64;
    int overflow_count;
    int ink_dots;
} RenderResult;

RenderResult *render_job(const char *product_json, const char *template_json,
                         const char *model_id, double length_mm, Fonts *fonts,
                         const char *font_override, int want_png,
                         int want_raster, int cut);
void render_result_free(RenderResult *r);
int render_result_has_errors(const RenderResult *r);

#ifdef __cplusplus
}
#endif

#endif
