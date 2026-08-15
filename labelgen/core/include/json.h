#ifndef BAKELABEL_JSON_H
#define BAKELABEL_JSON_H

#ifdef __cplusplus
extern "C" {
#endif

typedef enum {
    JV_NULL,
    JV_BOOL,
    JV_NUM,
    JV_STR,
    JV_ARR,
    JV_OBJ
} JvType;

typedef struct Jv {
    JvType type;
    int i;
    double f;
    char *s;
    char *key;
    struct Jv *child;
    struct Jv *next;
} Jv;

Jv *jv_parse(const char *text);
void jv_free(Jv *v);
Jv *jv_null(void);
Jv *jv_bool(int b);
Jv *jv_num(double f);
Jv *jv_str(const char *s);
Jv *jv_arr(void);
Jv *jv_obj(void);
Jv *jv_arr_push(Jv *arr, Jv *item);
Jv *jv_obj_set(Jv *obj, const char *key, Jv *val);
Jv *jv_obj_get(const Jv *obj, const char *key);
const char *jv_get_str(const Jv *v, const char *key, const char *dflt);
double jv_get_num(const Jv *v, const char *key, double dflt);
int jv_get_int(const Jv *v, const char *key, int dflt);
int jv_get_bool(const Jv *v, const char *key, int dflt);
const char *jv_as_str(const Jv *v, const char *dflt);
double jv_as_num(const Jv *v, double dflt);
int jv_array_len(const Jv *arr);
Jv *jv_array_item(const Jv *arr, int idx);
char *jv_dump(const Jv *v);

#ifdef __cplusplus
}
#endif

#endif
