//! Prints a chase: a pointer moving at up to 600 px/s toward the shy button.
use teqli_core::{out, Scene, Vec2, OUT_STRIDE};
fn main() {
    let mut s = Scene::from_json(include_str!("../../examples/shy-delete.teq.json")).unwrap();
    let b = s.node_index("n_delete").unwrap();
    let mut ptr = Vec2::new(230.0, 310.0);
    let mut caught = 0;
    for i in 0..600 {
        let o = &s.output()[b * OUT_STRIDE..];
        let p = Vec2::new(o[out::X], o[out::Y]);
        let step = (p - ptr).len().min(5.0);
        ptr = ptr + (p - ptr).norm_or(Vec2::ZERO) * step;
        s.set_pointer(ptr.x, ptr.y, true);
        s.advance_steps(1);
        let o = &s.output()[b * OUT_STRIDE..];
        let on = (ptr.x - o[out::X]).abs() < 60.0 && (ptr.y - o[out::Y]).abs() < 22.0;
        caught += on as u32;
        if i % 20 == 0 {
            println!(
                "{i:4} ptr ({:6.1},{:6.1}) btn ({:6.1},{:6.1}) on={on}",
                ptr.x,
                ptr.y,
                o[out::X],
                o[out::Y]
            );
        }
    }
    println!("pointer on the button {caught}/600 steps");
}
