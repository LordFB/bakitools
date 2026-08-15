#ifndef BAKELABEL_FONT_H
#define BAKELABEL_FONT_H

#include <stddef.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef struct stbtt_fontinfo stbtt_fontinfo;

typedef struct FontFace {
    stbtt_fontinfo *info;
    unsigned char *data;
    int data_size;
    char family[64];
    char weight[32];
    int is_bold;
} FontFace;

typedef struct Fonts {
    FontFace *faces;
    int n_faces;
    int cap_faces;
} Fonts;

Fonts *fonts_new(void);
void fonts_free(Fonts *f);
int fonts_load_dir(Fonts *f, const char *dir);
int fonts_load_mem(Fonts *f, const void *data, int size, const char *family,
                   const char *weight);
FontFace *fonts_face(Fonts *f, const char *family, int bold);
FontFace *fonts_any(Fonts *f);
int fonts_count(Fonts *f);
void fonts_list_json(Fonts *f, char *out, size_t outsz);

#ifdef __cplusplus
}
#endif

#endif
