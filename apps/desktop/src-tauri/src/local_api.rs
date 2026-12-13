//! Keep the packaged API available for the lifetime of this desktop process.
//! This module is enabled only by the desktop build, never by the web preview.
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::{self, Write},
    net::{Ipv4Addr, TcpListener},
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    thread,
    time::{Duration, Instant},
};

const API: &[u8] = include_bytes!(env!("METIS_API_BINARY"));
const ISSUER: &str = env!("METIS_API_ISSUER");
const CREATE_NO_WINDOW: u32 = 0x0800_0000;
const PORT: u16 = 5080;

fn install(directory: &Path) -> io::Result<PathBuf> {
    fs::create_dir_all(directory)?;
    let path = directory.join("PersonalOS.Api.exe");
    let matches = fs::metadata(&path).is_ok_and(|m| m.len() == API.len() as u64)
        && fs::read(&path).is_ok_and(|bytes| Sha256::digest(&bytes) == Sha256::digest(API));
    if !matches {
        // A partial write must never replace a working copy.
        let temporary = directory.join(format!("api-{}.tmp", std::process::id()));
        let mut file = fs::File::create_new(&temporary)?;
        let result = (|| {
            file.write_all(API)?;
            file.sync_all()?;
            drop(file);
            fs::rename(&temporary, &path)
        })();
        if result.is_err() {
            let _ = fs::remove_file(temporary);
        }
        result?;
    }
    Ok(path)
}

fn launch(directory: &Path) -> io::Result<Child> {
    let path = install(directory)?;
    let environment = if cfg!(debug_assertions) { "Development" } else { "Production" };
    let mut command = Command::new(path);
    command.current_dir(directory)
        .creation_flags(CREATE_NO_WINDOW)
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .env("DOTNET_ENVIRONMENT", environment)
        .env("ASPNETCORE_ENVIRONMENT", environment)
        .env("METIS_DESKTOP_API", "1")
        .env("DOTNET_DISABLE_GUI_ERRORS", "1");
    if !ISSUER.is_empty() {
        command.env("Identity__Provider", "Supabase")
            .env("Identity__Authority", ISSUER);
    }
    command.spawn()
}

fn supervise(directory: PathBuf) {
    let mut delay = 1;
    loop {
        // Respect an existing dev:api. Never signal or terminate an external process.
        if TcpListener::bind((Ipv4Addr::LOCALHOST, PORT)).is_err() {
            thread::sleep(Duration::from_secs(3));
            continue;
        }
        let started = Instant::now();
        if let Ok(mut child) = launch(&directory) {
            // Child::wait closes stdin before waiting. Keep the writer separately
            // until the API exits or Windows closes Metis's handles on process exit.
            let _parent_pipe = child.stdin.take();
            let _ = child.wait();
        }
        if started.elapsed() >= Duration::from_secs(30) {
            delay = 1;
        }
        thread::sleep(Duration::from_secs(delay));
        delay = (delay * 2).min(60);
    }
}

pub fn start(directory: PathBuf) {
    // Never block the window or offline access on the API.
    let _ = thread::Builder::new().name("metis-api".into()).spawn(move || supervise(directory));
}
