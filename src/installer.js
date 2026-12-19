"use strict";
// Atualizacao dentro do app: baixa o zip da versao nova no GitHub, confere o SHA-256 que o proprio
// GitHub guarda, descompacta numa pasta de trabalho e entrega a troca dos arquivos a um script do
// PowerShell. O script espera o app fechar, copia por cima da pasta do app e abre o app de novo.
// As configuracoes ficam em %APPDATA%\Chacal Wiki, fora da pasta do app: a troca nao mexe nelas.

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFile, spawn } = require("child_process");
const { Readable, Transform } = require("stream");
const { pipeline } = require("stream/promises");

const REPO = "ChacalCoach/Chacal-Wiki";
const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const DIGEST = /^sha256:([0-9a-f]{64})$/;
const EXE = "Chacal Wiki.exe";
const MAX_ZIP = 600 * 1024 * 1024; // o zip de hoje tem ~140 MB
const STALL_MS = 30000; // sem receber nada por 30 s: desiste
const UNSAFE = /[%^&|<>!"]/;

// Erro com texto para a pessoa ler (os outros viram "Não consegui atualizar.")
class UpdateError extends Error {}

// Script que roda depois que o app fecha. So texto ASCII (o PowerShell 5 le sem BOM).
const SCRIPT = String.raw`param(
  [Parameter(Mandatory)][int]$ProcId,
  [Parameter(Mandatory)][string]$Source,
  [Parameter(Mandatory)][string]$Dest,
  [Parameter(Mandatory)][string]$Work,
  [Parameter(Mandatory)][string]$Log
)
$ErrorActionPreference = 'Stop'
function Say($m) { try { Add-Content -LiteralPath $Log -Value ((Get-Date -Format s) + ' ' + $m) } catch {} }
$exe = Join-Path $Dest 'Chacal Wiki.exe'
$asar = Join-Path $Dest 'resources\app.asar'
$bak = Join-Path $Work 'backup'
$ok = $false
try {
  Say 'Esperando o app fechar'
  $p = Get-Process -Id $ProcId -ErrorAction SilentlyContinue
  if ($p) {
    $null = $p.WaitForExit(60000)
    if (-not $p.HasExited) { throw 'O app nao fechou em 60 s' }
  }
  Start-Sleep -Milliseconds 700
  New-Item -ItemType Directory -Force -Path $bak | Out-Null
  Copy-Item -LiteralPath $exe -Destination $bak -Force
  Copy-Item -LiteralPath $asar -Destination $bak -Force
  Say 'Copiando os arquivos novos'
  & robocopy.exe $Source $Dest /E /R:30 /W:1 /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { throw ('robocopy falhou, codigo ' + $LASTEXITCODE) }
  $ok = $true
  Say 'Atualizado'
} catch {
  Say ('Falha: ' + $_)
  try {
    Copy-Item -LiteralPath (Join-Path $bak 'Chacal Wiki.exe') -Destination $exe -Force
    Copy-Item -LiteralPath (Join-Path $bak 'app.asar') -Destination $asar -Force
    Say 'Versao antiga restaurada'
  } catch { Say ('Nao consegui restaurar: ' + $_) }
}
try { Start-Process -FilePath $exe -WorkingDirectory $Dest } catch { Say ('Nao consegui abrir o app: ' + $_) }
if ($ok) { Remove-Item -LiteralPath $Work -Recurse -Force -ErrorAction SilentlyContinue }
`;

// Pasta onde o app esta: da para gravar nela? (Program Files, por exemplo, nao deixa)
function canWrite(dir) {
  const probe = path.join(dir, `.teste-${process.pid}.tmp`);
  try {
    fs.writeFileSync(probe, "");
    fs.rmSync(probe, { force: true });
    return true;
  } catch {
    return false;
  }
}

// O zip tem uma pasta "Chacal Wiki 0.9.19" por fora: acha a pasta que tem o .exe
function findRoot(stage) {
  const has = (d) => fs.existsSync(path.join(d, EXE)) && fs.existsSync(path.join(d, "resources", "app.asar"));
  if (has(stage)) return stage;
  const dirs = fs.readdirSync(stage, { withFileTypes: true }).filter((e) => e.isDirectory());
  if (dirs.length === 1 && has(path.join(stage, dirs[0].name))) return path.join(stage, dirs[0].name);
  throw new UpdateError("O arquivo baixado não parece ser o Chacal Wiki.");
}

// tar.exe vem com o Windows 10 e 11 e le zip
function tarExtract(zip, to) {
  const tar = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe");
  return new Promise((resolve, reject) => {
    execFile(tar, ["-xf", zip, "-C", to], { windowsHide: true, timeout: 5 * 60 * 1000 }, (err) => (err ? reject(err) : resolve()));
  });
}

function startScript({ script, pid, source, dest, work, log }) {
  const ps = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const args = ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", script, "-ProcId", String(pid), "-Source", source, "-Dest", dest, "-Work", work, "-Log", log];
  return new Promise((resolve, reject) => {
    // O script precisa continuar vivo depois que o app fecha. O Node mata os filhos comuns ao sair, e
    // um PowerShell "detached" direto nao abre (fica sem console e sai sem rodar). Por isso o
    // "start" do cmd: ele cria o PowerShell fora do app, minimizado e escondido.
    const child = spawn("cmd.exe", ["/d", "/c", "start", "", "/min", ps, ...args], { detached: true, stdio: "ignore", windowsHide: true });
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
}

class Installer {
  // current: versao em uso. installDir: pasta do app. workDir: pasta de trabalho (apagada a cada tentativa).
  constructor({ current, installDir, workDir, logFile, pid = process.pid, fetchFn = (...a) => globalThis.fetch(...a), extract = tarExtract, launch = startScript, write = canWrite, onProgress = () => {} }) {
    Object.assign(this, { current, installDir, workDir, logFile, pid, fetch: fetchFn, extract, launch, write, onProgress });
    this.busy = false;
  }

  // Esta copia do app consegue se atualizar? (Windows, instalada numa pasta onde da para gravar)
  available() {
    const root = path.parse(this.installDir).root;
    // Os caminhos passam pelo cmd.exe: caracteres que ele leria como comando ficam de fora
    const plain = [this.installDir, this.workDir, this.logFile].every((p) => !UNSAFE.test(p));
    return process.platform === "win32" && plain && this.installDir !== root && this.write(this.installDir);
  }

  log(text) {
    try {
      fs.appendFileSync(this.logFile, `${new Date().toISOString()} ${text}\n`);
    } catch {}
  }

  // Apaga restos de uma atualizacao anterior
  cleanup() {
    fs.rm(this.workDir, { recursive: true, force: true }, () => {});
  }

  async run(version) {
    if (this.busy) throw new UpdateError("A atualização já está em andamento.");
    if (!VERSION.test(String(version))) throw new UpdateError("Versão inválida.");
    if (!this.available()) throw new UpdateError("Este app não consegue se atualizar sozinho. Baixe o zip novo.");
    this.busy = true;
    try {
      this.onProgress({ phase: "preparing" });
      fs.rmSync(this.workDir, { recursive: true, force: true });
      fs.mkdirSync(this.workDir, { recursive: true });
      const asset = await this.findAsset(version);
      const zip = path.join(this.workDir, asset.name);
      await this.download(asset, zip);
      this.onProgress({ phase: "extracting" });
      const stage = path.join(this.workDir, "novo");
      fs.mkdirSync(stage);
      await this.extract(zip, stage);
      const source = findRoot(stage);
      fs.rmSync(zip, { force: true }); // libera ~140 MB
      const script = path.join(this.workDir, "aplicar.ps1");
      fs.writeFileSync(script, SCRIPT, "utf8");
      this.log(`Versao ${version} pronta; trocando os arquivos`);
      await this.launch({ script, pid: this.pid, source, dest: this.installDir, work: this.workDir, log: this.logFile });
      this.onProgress({ phase: "restarting" });
    } catch (e) {
      this.busy = false;
      this.log(`Falha ao preparar ${version}: ${(e && e.stack) || e}`);
      fs.rm(this.workDir, { recursive: true, force: true }, () => {});
      throw e instanceof UpdateError ? e : new UpdateError("Não consegui atualizar.");
    }
  }

  // Pergunta ao GitHub qual e o zip desta versao, o tamanho e o SHA-256 dele
  async findAsset(version) {
    const name = `Chacal-Wiki-${version}.zip`;
    const prefix = `https://github.com/${REPO}/releases/download/v${version}/`;
    let rel;
    try {
      const r = await this.fetch(`https://api.github.com/repos/${REPO}/releases/tags/v${version}`, {
        headers: { Accept: "application/vnd.github+json", "User-Agent": `ChacalWiki/${this.current}` },
        signal: AbortSignal.timeout(15000),
      });
      if (!r.ok) throw new Error(`GitHub ${r.status}`);
      rel = await r.json();
    } catch (e) {
      throw new UpdateError("Não consegui falar com o GitHub.");
    }
    const a = rel && Array.isArray(rel.assets) ? rel.assets.find((x) => x && x.name === name) : null;
    if (!a || a.state !== "uploaded" || a.browser_download_url !== prefix + name) throw new UpdateError("Não achei o zip desta versão no GitHub.");
    if (!Number.isInteger(a.size) || a.size < 1 || a.size > MAX_ZIP) throw new UpdateError("O zip desta versão tem um tamanho estranho.");
    const d = DIGEST.exec(String(a.digest || ""));
    if (!d) throw new UpdateError("O GitHub não deu o código de conferência do zip.");
    return { name, url: a.browser_download_url, size: a.size, sha256: d[1] };
  }

  // Baixa para um arquivo .part e so renomeia se o tamanho e o SHA-256 baterem
  async download(asset, file) {
    const part = file + ".part";
    const ac = new AbortController();
    let stall;
    const arm = () => {
      clearTimeout(stall);
      stall = setTimeout(() => ac.abort(), STALL_MS);
    };
    const hash = crypto.createHash("sha256");
    let got = 0;
    let shown = -1;
    const meter = new Transform({
      transform: (chunk, _enc, cb) => {
        got += chunk.length;
        if (got > asset.size) return cb(new UpdateError("O arquivo baixado é maior do que o esperado."));
        hash.update(chunk);
        arm();
        const pct = Math.floor((got / asset.size) * 100);
        if (pct !== shown) {
          shown = pct;
          this.onProgress({ phase: "downloading", percent: pct });
        }
        cb(null, chunk);
      },
    });
    try {
      arm();
      this.onProgress({ phase: "downloading", percent: 0 });
      const r = await this.fetch(asset.url, { headers: { "User-Agent": `ChacalWiki/${this.current}` }, signal: ac.signal });
      if (!r.ok || !r.body) throw new Error(`download ${r.status}`);
      await pipeline(Readable.fromWeb(r.body), meter, fs.createWriteStream(part), { signal: ac.signal });
    } catch (e) {
      fs.rmSync(part, { force: true });
      if (ac.signal.aborted) throw new UpdateError("O download parou. Tente de novo.");
      throw e;
    } finally {
      clearTimeout(stall);
    }
    if (got !== asset.size || hash.digest("hex") !== asset.sha256) {
      fs.rmSync(part, { force: true });
      throw new UpdateError("O arquivo baixado veio com defeito. Tente de novo.");
    }
    fs.renameSync(part, file);
  }
}

module.exports = { Installer, UpdateError, SCRIPT, canWrite, findRoot, tarExtract, EXE };
