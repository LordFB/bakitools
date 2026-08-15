#ifndef BAKELABEL_DEVICE_H
#define BAKELABEL_DEVICE_H

#ifdef __cplusplus
extern "C" {
#endif

#define BAKELABEL_DPI 300
#define BAKELABEL_MM_PER_DOT (25.4 / (double)BAKELABEL_DPI)
#define BAKELABEL_DOTS_PER_MM ((double)BAKELABEL_DPI / 25.4)

typedef struct {
    const char *id;
    int bytes_per_row;
    int additional_offset_r;
    int mode_setting;
    int cutting;
    int expanded_mode;
    int compression;
    int two_color;
    int num_invalidate_bytes;
} QlModel;

typedef struct {
    const char *id;
    int tape_w;
    int tape_h;
    int die_cut;
    int dots_print_w;
    int dots_print_h;
    int offset_r;
    int feed_margin;
} QlLabel;

const QlModel *device_model_find(const char *id);
const QlModel *device_model_default(void);
const QlLabel *device_label_find(const char *id);

int device_raster_encode(const QlModel *m, const QlLabel *l,
                         const unsigned char *printable, int pw, int ph,
                         int cut, unsigned char **out, int *out_len);
int device_pcl_encode(const unsigned char *printable, int pw, int ph,
                      unsigned char **out, int *out_len);

#ifdef __cplusplus
}
#endif

#endif
