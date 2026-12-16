use std::ptr::null;

fn web_address(address: &str) -> Result<tauri::Url, ()> {
    if address.len() > 4096 || address.chars().any(|c| c.is_control() || c == '\\') {
        return Err(());
    }
    let parsed = tauri::Url::parse(address).map_err(|_| ())?;
    if !matches!(parsed.scheme(), "http" | "https") || !parsed.has_host()
        || !parsed.username().is_empty() || parsed.password().is_some()
    {
        return Err(());
    }
    Ok(parsed)
}

#[tauri::command]
pub fn open_bookmark(address: String) -> Result<(), ()> {
    #[link(name = "shell32")]
    extern "system" {
        fn ShellExecuteW(hwnd: isize, verb: *const u16, file: *const u16,
                         parameters: *const u16, directory: *const u16, show: i32) -> isize;
    }
    let url = web_address(&address)?;
    let file: Vec<u16> = url.as_str().encode_utf16().chain([0]).collect();
    let verb: Vec<u16> = "open".encode_utf16().chain([0]).collect();
    // Only a canonical HTTP(S) URL goes to the registered browser. No command string.
    let result = unsafe { ShellExecuteW(0, verb.as_ptr(), file.as_ptr(), null(), null(), 1) };
    if result > 32 { Ok(()) } else { Err(()) }
}

#[cfg(test)]
mod tests {
    use super::web_address;
    #[test]
    fn bookmark_only_accepts_web_urls() {
        assert!(web_address("https://example.org/a?day=2&sort=desc").is_ok());
        for bad in ["file:///C:/", "mailto:example@example.org", "javascript:void(0)",
                    "https://user:pass@example.org", "https://example.org\n", "C:\\test"] {
            assert!(web_address(bad).is_err());
        }
    }
}
