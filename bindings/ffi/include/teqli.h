/* Teqli runtime C API (Phase 0). MIT OR Apache-2.0.
 *
 * Strings in: UTF-8 pointer + byte length.
 * Strings out: a call returns the length; teqli_text_ptr(scene) gives the bytes,
 * valid until the next call on that scene.
 */
#ifndef TEQLI_H
#define TEQLI_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef struct TeqliScene TeqliScene;

/* Output layout: teqli_output_stride() floats per node, in document order. */
enum {
  TEQLI_OUT_X = 0,
  TEQLI_OUT_Y = 1,
  TEQLI_OUT_SCALE_X = 2,
  TEQLI_OUT_SCALE_Y = 3,
  TEQLI_OUT_ROTATION = 4, /* radians */
  TEQLI_OUT_LOOK_X = 5,   /* -1..1, where the eyes look */
  TEQLI_OUT_LOOK_Y = 6,
  TEQLI_OUT_BLINK = 7,    /* 0 open .. 1 closed */
  TEQLI_OUT_INTEREST = 8, /* 0..1 */
  TEQLI_OUT_AWAKE = 9,    /* 1 while moving */
  TEQLI_OUT_OPACITY = 10, /* includes its parents' */
  TEQLI_OUT_FILL = 11,    /* r, g, b, a; 0-1 */
  TEQLI_OUT_STROKE = 15,
  TEQLI_OUT_TEXT = 19,
  TEQLI_OUT_WRITE = 23    /* 0..1, how much of the words show */
};

size_t teqli_format_version(uint8_t *out, size_t cap);
uint8_t *teqli_alloc(size_t len);
void teqli_free(uint8_t *ptr, size_t len);

/* Returns NULL on failure; read the reason with teqli_last_error_*. */
TeqliScene *teqli_scene_load(const uint8_t *json, size_t len);
const uint8_t *teqli_last_error_ptr(void);
size_t teqli_last_error_len(void);
void teqli_scene_free(TeqliScene *scene);

/* Advance by dt seconds. Returns 1 while anything moves; 0 means the host can
 * stop drawing until the pointer or an input changes. */
uint32_t teqli_scene_step(TeqliScene *scene, float dt);
void teqli_scene_advance_steps(TeqliScene *scene, uint32_t steps);

void teqli_scene_set_pointer(TeqliScene *scene, float x, float y, uint32_t present);
uint32_t teqli_scene_pointer_down(TeqliScene *scene, float x, float y);
/* The press ended here: lets go of what was dragged. Call it for every pointer_down, then set_pointer
 * with present 0 for a finger. */
uint32_t teqli_scene_pointer_up(TeqliScene *scene, float x, float y);
/* The node a press here would pick up, and the node being dragged now. -1 for none. */
int32_t teqli_scene_draggable_at(TeqliScene *scene, float x, float y);
int32_t teqli_scene_dragged(TeqliScene *scene);
/* Scroll what is under (x, y) by a wheel's movement: the nearest frame, or the screen. 1 if it moved. */
uint32_t teqli_scene_scroll_by(TeqliScene *scene, float x, float y, float dx, float dy);
/* How far a frame has scrolled in pixels, or the screen for an empty id. NaN when it doesn't scroll. */
float teqli_scene_scrolled(TeqliScene *scene, const uint8_t *id, size_t id_len);
/* 1 while a finger is scrolling something, rather than pressing or dragging. */
uint32_t teqli_scene_scrolling(TeqliScene *scene);
/* 1 if the node has faded out: it can't be pressed and shouldn't be focused or read out. */
uint32_t teqli_scene_node_hidden(TeqliScene *scene, uint32_t node);
/* An input's value now (booleans as 0 or 1), or NaN if there is no such input. */
double teqli_scene_get_input(TeqliScene *scene, const uint8_t *id, size_t id_len);
uint32_t teqli_scene_set_input(TeqliScene *scene, const uint8_t *id, size_t id_len, double value);

uint32_t teqli_scene_node_count(TeqliScene *scene);
int32_t teqli_scene_node_index(TeqliScene *scene, const uint8_t *id, size_t id_len);
uint32_t teqli_output_stride(void);
const float *teqli_scene_output(TeqliScene *scene);

uint32_t teqli_scene_set_personality(TeqliScene *scene, uint32_t node, float energy, float curiosity,
                                     float shyness, float playfulness, float calm);
uint32_t teqli_scene_set_preset(TeqliScene *scene, uint32_t node, const uint8_t *name, size_t len);
uint32_t teqli_scene_get_personality(TeqliScene *scene, uint32_t node, float *out5);
/* How excited, bored and tired the node is, 0 to 1 each. */
uint32_t teqli_scene_get_mood(TeqliScene *scene, uint32_t node, float *out3);

/* Timelines, by id. Each returns 0 if there is no such timeline. */
uint32_t teqli_scene_play(TeqliScene *scene, const uint8_t *id, size_t len);
uint32_t teqli_scene_stop(TeqliScene *scene, const uint8_t *id, size_t len);
uint32_t teqli_scene_seek(TeqliScene *scene, const uint8_t *id, size_t len, float seconds);

size_t teqli_scene_next_event(TeqliScene *scene);
size_t teqli_scene_node_state(TeqliScene *scene, uint32_t node);
const uint8_t *teqli_text_ptr(TeqliScene *scene);

#ifdef __cplusplus
}
#endif
#endif
