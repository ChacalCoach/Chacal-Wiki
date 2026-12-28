"use strict";
// Uso (na pasta app):
//   node ferramentas/atualizacao.cjs chave            cria a chave de assinatura (uma vez so; nunca troca a que existe)
//   node ferramentas/atualizacao.cjs gerar            gera e assina os 2 arquivos da atualizacao com um clique
// A chave particular fica fora do projeto e NUNCA vai para o GitHub nem para o zip.
const fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto"), zlib = require("zlib");
const APP = path.join(__dirname, "..");
const KEY_DIR = process.env.CHACAL_CHAVE || path.join(os.homedir(), "ChacalWiki-chave");
const KEY_FILE = path.join(KEY_DIR, "chave-particular.pem");
const SRC = path.join(APP, "src", "updater.js");
const pkg = JSON.parse(fs.readFileSync(path.join(APP, "package.json"), "utf8"));
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");

function chave() {
  if (fs.existsSync(KEY_FILE)) return console.log("A chave ja existe; nao mexi nela.");
  if (!fs.readFileSync(SRC, "utf8").includes("@@CHAVE@@")) throw new Error("O app ja tem uma chave publica: use a chave particular dela (copia de seguranca).");
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  fs.mkdirSync(KEY_DIR, { recursive: true });
  fs.writeFileSync(KEY_FILE, privateKey.export({ type: "pkcs8", format: "pem" }), { flag: "wx", mode: 0o600 });
  fs.writeFileSync(path.join(KEY_DIR, "LEIA-ANTES.txt"), "Chave que libera as atualizacoes do Chacal Wiki.\r\n\r\n- Nao mande para ninguem e nao coloque no GitHub.\r\n- Guarde uma copia em um pendrive.\r\n- Se perder, quem usa o app vai precisar baixar a versao nova na mao.\r\n");
  const pub = publicKey.export({ type: "spki", format: "pem" }).split("\n")[1];
  fs.writeFileSync(SRC, fs.readFileSync(SRC, "utf8").replace("@@CHAVE@@", pub));
  console.log("Chave criada em", KEY_DIR);
}

async function gerar() {
  const asar = require("@electron/asar");
  const { BASE, readManifest } = require(SRC);
  const v = pkg.version;
  // A base mudou? Entao a atualizacao com um clique nao serve
  const now = { electron: pkg.devDependencies.electron, koffi: JSON.parse(fs.readFileSync(path.join(APP, "node_modules", "koffi", "package.json"), "utf8")).version };
  const baseFile = path.join(__dirname, "bases.json");
  const bases = fs.existsSync(baseFile) ? JSON.parse(fs.readFileSync(baseFile, "utf8")) : {};
  if (!bases[BASE]) fs.writeFileSync(baseFile, JSON.stringify({ ...bases, [BASE]: now }, null, 2) + "\n");
  else if (JSON.stringify(bases[BASE]) !== JSON.stringify(now)) throw new Error(`O Electron ou o koffi mudou desde a base ${BASE}. Suba o BASE em src/updater.js: esta versao precisa do download completo.`);
  const built = path.join(APP, `dist-${v}`, "win-unpacked", "resources", "app.asar");
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "chacal-atu-"));
  try {
    asar.extractAll(built, path.join(work, "a"));
    if (JSON.parse(fs.readFileSync(path.join(work, "a", "package.json"), "utf8")).version !== v) throw new Error("O programa montado e de outra versao.");
    // O koffi vem da pasta do programa
    for (const d of ["koffi", "@koromix"]) fs.rmSync(path.join(work, "a", "node_modules", d), { recursive: true, force: true });
    await asar.createPackage(path.join(work, "a"), path.join(work, "app.asar"));
    const file = fs.readFileSync(path.join(work, "app.asar"));
    const gz = zlib.gzipSync(file, { level: 9 });
    const dados = JSON.stringify({ app: "chacal-wiki", version: v, base: BASE, gzSize: gz.length, size: file.length, sha256: sha(file) });
    const text = JSON.stringify({ dados, assinatura: crypto.sign(null, Buffer.from(dados, "utf8"), fs.readFileSync(KEY_FILE, "utf8")).toString("base64") });
    readManifest(text); // confere com a chave publica que vai no app
    const out = path.join(APP, "..", "distribuir", `atualizacao-${v}`);
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, `atualizacao-${v}.json`), text);
    fs.writeFileSync(path.join(out, `atualizacao-${v}.asar.gz`), gz);
    console.log(`Pronto: ${out}\n${(gz.length / 1048576).toFixed(1)} MB para baixar (${(file.length / 1048576).toFixed(1)} MB aberto), base ${BASE}`);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

const cmd = { chave, gerar }[process.argv[2]];
if (!cmd) console.log("Use: chave ou gerar");
else Promise.resolve().then(cmd).catch((e) => (console.error("ERRO:", e.message), process.exit(1)));
