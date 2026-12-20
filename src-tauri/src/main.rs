// Research Tree desktop: the same web app (../app), in a native window, with
// native open/save dialogs and file access (see app/js/files.js), and the
// project's release pages opened in the browser (app/js/update.js).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .run(tauri::generate_context!())
        .expect("error while running Research Tree");
}
