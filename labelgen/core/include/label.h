#ifndef BAKELABEL_LABEL_H
#define BAKELABEL_LABEL_H

#include "json.h"

#define BAKELABEL_N_ALLERGENS 14

typedef struct {
    const char *text;
    int bold;
    int underline;
} Seg;

typedef struct {
    char *name;
    char *description;
    char *category;
    double net_weight_g;
    int count;
    int has_price;
    double price_eur;
    int has_price_per_kg;
    double price_per_kg_eur;
    char *barcode;
    char *lot;
    char *produced_on;
    char *best_before;
    char *date_type;
    char *storage;
    char *operator_name;
    char *operator_street;
    char *operator_postal;
    char *operator_city;
    char *operator_phone;
    char *origin;
    int n_ingredients;
    char **ing_names;
    int *ing_allergen;
    int present[BAKELABEL_N_ALLERGENS];
    int may_contain[BAKELABEL_N_ALLERGENS];
    int has_nutrition;
    double nut[7];
} LabelDoc;

LabelDoc *label_parse(const Jv *root);
void label_free(LabelDoc *doc);
Jv *label_issues(const LabelDoc *doc);

char *label_plain_field(const LabelDoc *doc, const char *field);
Seg *label_rich_field(const LabelDoc *doc, const char *field, int *n);
void label_free_segs(Seg *segs, int n);

int allergen_index_by_id(const char *id);
const char *allergen_id(int idx);
const char *allergen_nl(int idx);
const char *allergen_nl_label(void);

#endif
