// dump <index-store> <root/>: every occurrence in every file under <root>, one line each: path, line, roles, kind, USR, name, apart by tabs. Built and run by swift-oracle.mjs inside the Swift image, which holds indexstore.h and libIndexStore.
#include <indexstore/indexstore.h>
#include <stdio.h>
#include <string.h>

static indexstore_t store;
static const char *root;
static size_t rootlen;
struct file { char path[4096]; };

static bool occurrence(void *context, indexstore_occurrence_t found) {
  struct file *file = context;
  indexstore_symbol_t symbol = indexstore_occurrence_get_symbol(found);
  unsigned line, column;
  indexstore_occurrence_get_line_col(found, &line, &column);
  indexstore_string_ref_t usr = indexstore_symbol_get_usr(symbol), name = indexstore_symbol_get_name(symbol);
  printf("%s\t%u\t%llu\t%d\t%.*s\t%.*s\n", file->path, line, (unsigned long long)indexstore_occurrence_get_roles(found), (int)indexstore_symbol_get_kind(symbol), (int)usr.length, usr.data, (int)name.length, name.data);
  return true;
}

static bool dependency(void *context, indexstore_unit_dependency_t found) {
  struct file *file = context;
  if (indexstore_unit_dependency_get_kind(found) != INDEXSTORE_UNIT_DEPENDENCY_RECORD) return true;
  indexstore_string_ref_t path = indexstore_unit_dependency_get_filepath(found), name = indexstore_unit_dependency_get_name(found);
  if (path.length < rootlen || strncmp(path.data, root, rootlen)) return true;
  snprintf(file->path, sizeof file->path, "%.*s", (int)(path.length - rootlen), path.data + rootlen);
  char record[4096];
  snprintf(record, sizeof record, "%.*s", (int)name.length, name.data);
  indexstore_error_t error = 0;
  indexstore_record_reader_t reader = indexstore_record_reader_create(store, record, &error);
  if (!reader) return true;
  indexstore_record_reader_occurrences_apply_f(reader, file, occurrence);
  indexstore_record_reader_dispose(reader);
  return true;
}

static bool unit(void *context, indexstore_string_ref_t name) {
  (void)context;
  char unit_name[4096];
  snprintf(unit_name, sizeof unit_name, "%.*s", (int)name.length, name.data);
  indexstore_error_t error = 0;
  indexstore_unit_reader_t reader = indexstore_unit_reader_create(store, unit_name, &error);
  if (!reader) return true;
  struct file file;
  indexstore_unit_reader_dependencies_apply_f(reader, &file, dependency);
  indexstore_unit_reader_dispose(reader);
  return true;
}

int main(int count, char **args) {
  if (count != 3) return 2;
  indexstore_error_t error = 0;
  root = args[2];
  rootlen = strlen(root);
  store = indexstore_store_create(args[1], &error);
  if (!store) {
    fprintf(stderr, "%s\n", indexstore_error_get_description(error));
    return 1;
  }
  indexstore_store_units_apply_f(store, 0, 0, unit);
  return 0;
}
