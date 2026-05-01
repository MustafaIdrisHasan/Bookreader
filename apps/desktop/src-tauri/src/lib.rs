use tauri::Manager;
use tauri_plugin_shell::ShellExt;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .expect("failed to resolve app data dir");

            std::fs::create_dir_all(&app_data_dir).ok();

            let storage_path = app_data_dir.join("storage");
            let storage_env = storage_path.to_string_lossy().to_string();

            let sidecar_command = app
                .shell()
                .sidecar("booksync-backend")
                .expect("failed to create sidecar command")
                .env("STORAGE_PATH", &storage_env);

            let (mut rx, _child) = sidecar_command
                .spawn()
                .expect("failed to spawn backend sidecar");

            tauri::async_runtime::spawn(async move {
                use tauri_plugin_shell::process::CommandEvent;
                while let Some(event) = rx.recv().await {
                    match event {
                        CommandEvent::Stdout(line) => {
                            let text = String::from_utf8_lossy(&line);
                            print!("[backend] {text}");
                        }
                        CommandEvent::Stderr(line) => {
                            let text = String::from_utf8_lossy(&line);
                            eprint!("[backend:err] {text}");
                        }
                        CommandEvent::Terminated(payload) => {
                            eprintln!(
                                "[backend] process exited with code {:?}",
                                payload.code
                            );
                            break;
                        }
                        _ => {}
                    }
                }
            });

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running BookSync");
}
