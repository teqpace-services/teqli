// The core's C ABI for Kotlin. Text crosses as UTF-8 bytes. MIT OR Apache-2.0.
#include <jni.h>
#include "teqli.h"

#define FN(type, name) JNIEXPORT type JNICALL Java_com_teqpace_teqli_Native_##name
#define SCENE ((TeqliScene *)(intptr_t)h)

static jbyteArray bytes(JNIEnv *e, const uint8_t *p, size_t n) {
  jbyteArray out = (*e)->NewByteArray(e, (jsize)n);
  if (out && n) (*e)->SetByteArrayRegion(e, out, 0, (jsize)n, (const jbyte *)p);
  return out;
}
#define WITH(text, call)                                                                \
  jsize n = (*e)->GetArrayLength(e, text);                                              \
  jbyte *b = (*e)->GetByteArrayElements(e, text, 0);                                    \
  if (!b) return 0;                                                                     \
  const uint8_t *p = (const uint8_t *)b;                                                \
  __typeof__(call) r = call;                                                            \
  (*e)->ReleaseByteArrayElements(e, text, b, JNI_ABORT);

FN(jlong, load)(JNIEnv *e, jobject o, jbyteArray json) { WITH(json, teqli_scene_load(p, (size_t)n)) return (jlong)(intptr_t)r; }
FN(jbyteArray, error)(JNIEnv *e, jobject o) { return bytes(e, teqli_last_error_ptr(), teqli_last_error_len()); }
FN(void, free)(JNIEnv *e, jobject o, jlong h) { teqli_scene_free(SCENE); }
FN(jboolean, step)(JNIEnv *e, jobject o, jlong h, jfloat dt) { return teqli_scene_step(SCENE, dt) != 0; }
FN(void, advance)(JNIEnv *e, jobject o, jlong h, jint steps) { teqli_scene_advance_steps(SCENE, (uint32_t)steps); }
FN(void, pointer)(JNIEnv *e, jobject o, jlong h, jfloat x, jfloat y, jboolean here) { teqli_scene_set_pointer(SCENE, x, y, here); }
FN(void, press)(JNIEnv *e, jobject o, jlong h, jfloat x, jfloat y) { teqli_scene_pointer_down(SCENE, x, y); }
FN(void, release)(JNIEnv *e, jobject o, jlong h, jfloat x, jfloat y) { teqli_scene_pointer_up(SCENE, x, y); }
FN(jint, draggable)(JNIEnv *e, jobject o, jlong h, jfloat x, jfloat y) { return teqli_scene_draggable_at(SCENE, x, y); }
FN(jint, dragged)(JNIEnv *e, jobject o, jlong h) { return teqli_scene_dragged(SCENE); }
FN(jboolean, hidden)(JNIEnv *e, jobject o, jlong h, jint i) { return teqli_scene_node_hidden(SCENE, (uint32_t)i) != 0; }
FN(jdouble, value)(JNIEnv *e, jobject o, jlong h, jbyteArray id) { WITH(id, teqli_scene_get_input(SCENE, p, (size_t)n)) return r; }
FN(jboolean, input)(JNIEnv *e, jobject o, jlong h, jbyteArray id, jdouble v) { WITH(id, teqli_scene_set_input(SCENE, p, (size_t)n, v)) return r != 0; }
FN(jboolean, play)(JNIEnv *e, jobject o, jlong h, jbyteArray id) { WITH(id, teqli_scene_play(SCENE, p, (size_t)n)) return r != 0; }
FN(jboolean, stop)(JNIEnv *e, jobject o, jlong h, jbyteArray id) { WITH(id, teqli_scene_stop(SCENE, p, (size_t)n)) return r != 0; }
FN(jint, index)(JNIEnv *e, jobject o, jlong h, jbyteArray id) { WITH(id, teqli_scene_node_index(SCENE, p, (size_t)n)) return r; }
FN(jint, count)(JNIEnv *e, jobject o, jlong h) { return (jint)teqli_scene_node_count(SCENE); }
FN(jint, stride)(JNIEnv *e, jobject o) { return (jint)teqli_output_stride(); }
FN(void, output)(JNIEnv *e, jobject o, jlong h, jfloatArray into) { (*e)->SetFloatArrayRegion(e, into, 0, (*e)->GetArrayLength(e, into), teqli_scene_output(SCENE)); }
FN(jbyteArray, event)(JNIEnv *e, jobject o, jlong h) { size_t n = teqli_scene_next_event(SCENE); return n ? bytes(e, teqli_text_ptr(SCENE), n) : 0; }
FN(jbyteArray, state)(JNIEnv *e, jobject o, jlong h, jint i) { size_t n = teqli_scene_node_state(SCENE, (uint32_t)i); return bytes(e, teqli_text_ptr(SCENE), n); }
