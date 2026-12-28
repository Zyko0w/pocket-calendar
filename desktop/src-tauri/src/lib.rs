use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, WindowEvent,
};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};

/// Ouvre un lien d'événement dans le navigateur. Le texte peut venir d'un calendrier importé : https seulement.
#[tauri::command]
fn open_link(url: String) -> Result<(), String> {
    let parsed = tauri::Url::parse(&url).map_err(|_| "Lien illisible.".to_string())?;
    if parsed.scheme() != "https" || !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("Seuls les liens https sont ouverts.".into());
    }
    tauri_plugin_opener::open_url(parsed.as_str(), None::<&str>).map_err(|e| e.to_string())
}

/// Écrit l'agenda dans Téléchargements, sans jamais remplacer un fichier. Renvoie le nom choisi.
#[tauri::command]
fn save_ics(app: AppHandle, text: String) -> Result<String, String> {
    let dir = app.path().download_dir().map_err(|e| e.to_string())?;
    write_new(&dir, &text).map_err(|e| e.to_string())
}

fn write_new(dir: &std::path::Path, text: &str) -> std::io::Result<String> {
    for n in 1..1000 {
        let name = if n == 1 { "Pocket Calendar.ics".to_string() } else { format!("Pocket Calendar ({n}).ics") };
        match std::fs::OpenOptions::new().write(true).create_new(true).open(dir.join(&name)) {
            Ok(mut f) => {
                std::io::Write::write_all(&mut f, text.as_bytes())?;
                return Ok(name);
            }
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(e),
        }
    }
    Err(std::io::Error::other("trop de fichiers du même nom"))
}

const TOOLTIP: &str = "Pocket Calendar : les alarmes restent actives";

/// Prochain événement au survol de l'icône. Windows coupe l'infobulle à 127 caractères.
#[tauri::command]
fn next_event(app: AppHandle, text: String) {
    let text = if text.is_empty() { TOOLTIP.to_string() } else { text.chars().take(120).collect() };
    if let Some(tray) = app.tray_by_id("main-tray") {
        let _ = tray.set_tooltip(Some(text));
    }
}

/// Ramène la fenêtre principale au premier plan.
fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Un second lancement réaffiche simplement la fenêtre existante.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .invoke_handler(tauri::generate_handler![open_link, save_ics, next_event])
        .setup(|app| {
            let autostart = app.autolaunch();
            let enabled = autostart.is_enabled().unwrap_or(false);

            let open = MenuItem::with_id(app, "open", "Ouvrir Pocket Calendar", true, None::<&str>)?;
            let boot = CheckMenuItem::with_id(app, "autostart", "Lancer au démarrage de Windows", true, enabled, None::<&str>)?;
            let sep = PredefinedMenuItem::separator(app)?;
            let quit = MenuItem::with_id(app, "quit", "Quitter (les alarmes s'arrêtent)", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &boot, &sep, &quit])?;

            let boot_item = boot.clone();
            TrayIconBuilder::with_id("main-tray")
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip(TOOLTIP)
                .menu(&menu)
                .on_menu_event(move |app, event| match event.id.as_ref() {
                    "open" => show_main(app),
                    "autostart" => {
                        let al = app.autolaunch();
                        let now = al.is_enabled().unwrap_or(false);
                        let _ = if now { al.disable() } else { al.enable() };
                        let _ = boot_item.set_checked(al.is_enabled().unwrap_or(!now));
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main(tray.app_handle());
                    }
                })
                .build(app)?;

            // Lancé au démarrage de Windows : on reste discret dans la zone de notification.
            if std::env::args().any(|a| a == "--minimized") {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.hide();
                }
            }
            Ok(())
        })
        // Fermer la fenêtre la cache : l'app continue de surveiller les alarmes.
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let _ = window.hide();
                api.prevent_close();
            }
        })
        .run(tauri::generate_context!())
        .expect("impossible de démarrer Pocket Calendar");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn seuls_les_liens_https_passent() {
        for bad in ["http://a.fr", "file:///C:/Windows/System32/calc.exe", "ms-settings:", "javascript:alert(1)", "https://zoom.us@pirate.fr/", "C:\\Windows\\System32\\calc.exe", ""] {
            assert!(open_link(bad.into()).is_err(), "{bad}");
        }
    }

    #[test]
    fn l_export_ne_remplace_rien() {
        let dir = std::env::temp_dir().join(format!("pocket-calendar-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        assert_eq!(write_new(&dir, "a").unwrap(), "Pocket Calendar.ics");
        assert_eq!(write_new(&dir, "b").unwrap(), "Pocket Calendar (2).ics");
        assert_eq!(std::fs::read_to_string(dir.join("Pocket Calendar.ics")).unwrap(), "a");
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
