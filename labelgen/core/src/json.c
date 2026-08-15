#include "json.h"

#include "common.h"

#include <ctype.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static Jv *parse_value(const char **pp);

static void skip_ws(const char **pp) {
    const char *p = *pp;
    while (*p && isspace((unsigned char)*p)) p++;
    *pp = p;
}

static void utf8_encode(unsigned int cp, char out[4], int *n) {
    if (cp < 0x80) {
        out[0] = (char)cp;
        *n = 1;
    } else if (cp < 0x800) {
        out[0] = (char)(0xC0 | (cp >> 6));
        out[1] = (char)(0x80 | (cp & 63));
        *n = 2;
    } else if (cp < 0x10000) {
        out[0] = (char)(0xE0 | (cp >> 12));
        out[1] = (char)(0x80 | ((cp >> 6) & 63));
        out[2] = (char)(0x80 | (cp & 63));
        *n = 3;
    } else {
        out[0] = (char)(0xF0 | (cp >> 18));
        out[1] = (char)(0x80 | ((cp >> 12) & 63));
        out[2] = (char)(0x80 | ((cp >> 6) & 63));
        out[3] = (char)(0x80 | (cp & 63));
        *n = 4;
    }
}

static int hex_val(int c) {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return -1;
}

static char *parse_string(const char **pp) {
    const char *p = *pp;
    size_t cap = 32, len = 0;
    char *out = xmalloc(cap);
    if (*p != '"') return NULL;
    p++;
    while (*p && *p != '"') {
        unsigned char c = (unsigned char)*p;
        if (c == '\\') {
            p++;
            if (!*p) break;
            switch (*p) {
                case '"':  out[len++] = '"'; p++; break;
                case '\\': out[len++] = '\\'; p++; break;
                case '/':  out[len++] = '/'; p++; break;
                case 'b':  out[len++] = '\b'; p++; break;
                case 'f':  out[len++] = '\f'; p++; break;
                case 'n':  out[len++] = '\n'; p++; break;
                case 'r':  out[len++] = '\r'; p++; break;
                case 't':  out[len++] = '\t'; p++; break;
                case 'u': {
                    int i;
                    unsigned int cp = 0;
                    p++;
                    for (i = 0; i < 4; i++) {
                        int hv = hex_val((unsigned char)p[i]);
                        if (hv < 0) return NULL;
                        cp = (cp << 4) | (unsigned)hv;
                    }
                    p += 4;
                    if (cp >= 0xD800 && cp <= 0xDBFF && p[0] == '\\' && p[1] == 'u') {
                        unsigned int lo = 0;
                        int i2;
                        for (i2 = 0; i2 < 4; i2++) {
                            int hv = hex_val((unsigned char)p[2 + i2]);
                            if (hv < 0) break;
                            lo = (lo << 4) | (unsigned)hv;
                        }
                        if (i2 == 4 && lo >= 0xDC00 && lo <= 0xDFFF) {
                            cp = 0x10000 + ((cp - 0xD800) << 10) + (lo - 0xDC00);
                            p += 6;
                        }
                    }
                    {
                        char ub[4];
                        int un;
                        utf8_encode(cp, ub, &un);
                        memcpy(out + len, ub, (size_t)un);
                        len += (size_t)un;
                    }
                    break;
                }
                default:
                    return NULL;
            }
        } else {
            if (len + 1 >= cap) {
                cap *= 2;
                out = realloc(out, cap);
            }
            out[len++] = (char)c;
            p++;
        }
        if (len + 1 >= cap) {
            cap *= 2;
            out = realloc(out, cap);
        }
    }
    if (*p != '"') {
        free(out);
        return NULL;
    }
    p++;
    out[len] = 0;
    *pp = p;
    return out;
}

static Jv *parse_string_value(const char **pp) {
    Jv *v = jv_str("");
    char *s = parse_string(pp);
    if (!s) {
        jv_free(v);
        return NULL;
    }
    free(v->s);
    v->s = s;
    return v;
}

static Jv *parse_number(const char **pp) {
    const char *p = *pp;
    const char *start = p;
    char buf[64];
    size_t n;
    double d;
    while ((isdigit((unsigned char)*p)) || *p == '.' || *p == '-' || *p == '+' ||
           *p == 'e' || *p == 'E')
        p++;
    n = (size_t)(p - start);
    if (n >= sizeof(buf)) return NULL;
    memcpy(buf, start, n);
    buf[n] = 0;
    d = strtod(buf, NULL);
    *pp = p;
    return jv_num(d);
}

static Jv *parse_value(const char **pp) {
    Jv *v;
    skip_ws(pp);
    if (!**pp) return NULL;
    if (**pp == '{') {
        v = jv_obj();
        (*pp)++;
        for (;;) {
            char *key;
            Jv *val;
            skip_ws(pp);
            if (**pp == '}') {
                (*pp)++;
                break;
            }
            if (**pp != '"') {
                jv_free(v);
                return NULL;
            }
            key = parse_string(pp);
            if (!key) {
                jv_free(v);
                return NULL;
            }
            skip_ws(pp);
            if (**pp != ':') {
                free(key);
                jv_free(v);
                return NULL;
            }
            (*pp)++;
            val = parse_value(pp);
            if (!val) {
                free(key);
                jv_free(v);
                return NULL;
            }
            val->key = key;
            jv_obj_set(v, NULL, val);
            skip_ws(pp);
            if (**pp == ',') {
                (*pp)++;
            } else if (**pp == '}') {
                (*pp)++;
                break;
            } else {
                jv_free(v);
                return NULL;
            }
        }
        return v;
    }
    if (**pp == '[') {
        v = jv_arr();
        (*pp)++;
        for (;;) {
            Jv *item;
            skip_ws(pp);
            if (**pp == ']') {
                (*pp)++;
                break;
            }
            item = parse_value(pp);
            if (!item) {
                jv_free(v);
                return NULL;
            }
            jv_arr_push(v, item);
            skip_ws(pp);
            if (**pp == ',') {
                (*pp)++;
            } else if (**pp == ']') {
                (*pp)++;
                break;
            } else {
                jv_free(v);
                return NULL;
            }
        }
        return v;
    }
    if (**pp == '"') return parse_string_value(pp);
    if (**pp == 't') {
        if (strncmp(*pp, "true", 4) == 0) {
            *pp += 4;
            return jv_bool(1);
        }
        return NULL;
    }
    if (**pp == 'f') {
        if (strncmp(*pp, "false", 5) == 0) {
            *pp += 5;
            return jv_bool(0);
        }
        return NULL;
    }
    if (**pp == 'n') {
        if (strncmp(*pp, "null", 4) == 0) {
            *pp += 4;
            return jv_null();
        }
        return NULL;
    }
    if (**pp == '-' || isdigit((unsigned char)**pp)) return parse_number(pp);
    return NULL;
}

Jv *jv_parse(const char *text) {
    const char *p = text;
    Jv *v = parse_value(&p);
    if (!v) return NULL;
    skip_ws(&p);
    if (*p) {
        jv_free(v);
        return NULL;
    }
    return v;
}

void jv_free(Jv *v) {
    Jv *c, *n;
    if (!v) return;
    c = v->child;
    while (c) {
        n = c->next;
        jv_free(c);
        c = n;
    }
    free(v->s);
    free(v->key);
    free(v);
}

Jv *jv_null(void) {
    Jv *v = xcalloc(1, sizeof(Jv));
    v->type = JV_NULL;
    return v;
}

Jv *jv_bool(int b) {
    Jv *v = xcalloc(1, sizeof(Jv));
    v->type = JV_BOOL;
    v->i = b ? 1 : 0;
    return v;
}

Jv *jv_num(double f) {
    Jv *v = xcalloc(1, sizeof(Jv));
    v->type = JV_NUM;
    v->f = f;
    return v;
}

Jv *jv_str(const char *s) {
    Jv *v = xcalloc(1, sizeof(Jv));
    v->type = JV_STR;
    v->s = xstrdup(s ? s : "");
    return v;
}

Jv *jv_arr(void) {
    Jv *v = xcalloc(1, sizeof(Jv));
    v->type = JV_ARR;
    return v;
}

Jv *jv_obj(void) {
    Jv *v = xcalloc(1, sizeof(Jv));
    v->type = JV_OBJ;
    return v;
}

Jv *jv_arr_push(Jv *arr, Jv *item) {
    Jv *tail = arr->child;
    if (!tail) {
        arr->child = item;
        return arr;
    }
    while (tail->next) tail = tail->next;
    tail->next = item;
    return arr;
}

Jv *jv_obj_set(Jv *obj, const char *key, Jv *val) {
    Jv *tail = obj->child;
    if (key) {
        free(val->key);
        val->key = xstrdup(key);
    }
    if (!tail) {
        obj->child = val;
        return obj;
    }
    while (tail->next) tail = tail->next;
    tail->next = val;
    return obj;
}

Jv *jv_obj_get(const Jv *obj, const char *key) {
    const Jv *c;
    if (!obj || obj->type != JV_OBJ) return NULL;
    for (c = obj->child; c; c = c->next) {
        if (c->key && strcmp(c->key, key) == 0) return (Jv *)c;
    }
    return NULL;
}

const char *jv_get_str(const Jv *v, const char *key, const char *dflt) {
    Jv *c = jv_obj_get(v, key);
    return jv_as_str(c, dflt);
}

double jv_get_num(const Jv *v, const char *key, double dflt) {
    Jv *c = jv_obj_get(v, key);
    return jv_as_num(c, dflt);
}

int jv_get_int(const Jv *v, const char *key, int dflt) {
    return (int)jv_get_num(v, key, (double)dflt);
}

int jv_get_bool(const Jv *v, const char *key, int dflt) {
    Jv *c = jv_obj_get(v, key);
    if (!c) return dflt;
    if (c->type == JV_BOOL) return c->i;
    if (c->type == JV_NUM) return c->f != 0;
    return dflt;
}

const char *jv_as_str(const Jv *v, const char *dflt) {
    if (!v) return dflt;
    if (v->type == JV_STR) return v->s;
    return dflt;
}

double jv_as_num(const Jv *v, double dflt) {
    if (!v) return dflt;
    if (v->type == JV_NUM) return v->f;
    if (v->type == JV_BOOL) return v->i ? 1.0 : 0.0;
    if (v->type == JV_STR && v->s && *v->s) return strtod(v->s, NULL);
    return dflt;
}

int jv_array_len(const Jv *arr) {
    const Jv *c;
    int n = 0;
    if (!arr || arr->type != JV_ARR) return 0;
    for (c = arr->child; c; c = c->next) n++;
    return n;
}

Jv *jv_array_item(const Jv *arr, int idx) {
    const Jv *c;
    int i = 0;
    if (!arr || arr->type != JV_ARR) return NULL;
    for (c = arr->child; c; c = c->next, i++)
        if (i == idx) return (Jv *)c;
    return NULL;
}

typedef struct {
    char *data;
    int len;
    int cap;
} SB;

static void sb_push(SB *sb, char c) {
    if (sb->len + 2 >= sb->cap) {
        sb->cap = sb->cap ? sb->cap * 2 : 256;
        sb->data = realloc(sb->data, (size_t)sb->cap);
    }
    sb->data[sb->len++] = c;
}

static void sb_str(SB *sb, const char *s) {
    while (*s) sb_push(sb, *s++);
}

static void dump_str(SB *sb, const char *s) {
    sb_push(sb, '"');
    for (; *s; s++) {
        unsigned char c = (unsigned char)*s;
        switch (c) {
            case '"':
                sb_str(sb, "\\\"");
                break;
            case '\\':
                sb_str(sb, "\\\\");
                break;
            case '\n':
                sb_str(sb, "\\n");
                break;
            case '\r':
                sb_str(sb, "\\r");
                break;
            case '\t':
                sb_str(sb, "\\t");
                break;
            case '\b':
                sb_str(sb, "\\b");
                break;
            case '\f':
                sb_str(sb, "\\f");
                break;
            default:
                if (c < 0x20) {
                    char hex[8];
                    snprintf(hex, sizeof(hex), "\\u%04x", c);
                    sb_str(sb, hex);
                } else {
                    sb_push(sb, (char)c);
                }
        }
    }
    sb_push(sb, '"');
}

static void dump_value(SB *sb, const Jv *v) {
    const Jv *c;
    char num[64];
    if (!v) {
        sb_str(sb, "null");
        return;
    }
    switch (v->type) {
        case JV_NULL:
            sb_str(sb, "null");
            break;
        case JV_BOOL:
            sb_str(sb, v->i ? "true" : "false");
            break;
        case JV_NUM:
            snprintf(num, sizeof(num), "%.15g", v->f);
            sb_str(sb, num);
            break;
        case JV_STR:
            dump_str(sb, v->s);
            break;
        case JV_ARR:
            sb_push(sb, '[');
            for (c = v->child; c; c = c->next) {
                if (c != v->child) sb_push(sb, ',');
                dump_value(sb, c);
            }
            sb_push(sb, ']');
            break;
        case JV_OBJ:
            sb_push(sb, '{');
            for (c = v->child; c; c = c->next) {
                if (c != v->child) sb_push(sb, ',');
                if (c->key) dump_str(sb, c->key);
                sb_push(sb, ':');
                dump_value(sb, c);
            }
            sb_push(sb, '}');
            break;
    }
}

char *jv_dump(const Jv *v) {
    SB sb = {NULL, 0, 0};
    sb_push(&sb, 0);
    sb.len = 0;
    dump_value(&sb, v);
    sb_push(&sb, 0);
    return sb.data;
}
