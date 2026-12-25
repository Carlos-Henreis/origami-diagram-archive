// Confere os arquivos de passos. Roda antes do "next build", e um erro barra a publicação.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { descrever } from "../app/lib/dobras/leitor";
import { montarRoteiro } from "../app/lib/dobras/roteiro";

const PASTA = path.join(process.cwd(), "src/content/animations");
const DIAGRAMAS = path.join(process.cwd(), "src/content/diagrams");

const arquivos = existsSync(PASTA)
  ? readdirSync(PASTA).filter((a) => /\.ya?ml$/.test(a)).sort()
  : [];
let erros = 0;

for (const arquivo of arquivos) {
  const { problemas } = montarRoteiro(readFileSync(path.join(PASTA, arquivo), "utf8"));
  const slug = arquivo.replace(/\.ya?ml$/, "");
  if (!existsSync(path.join(DIAGRAMAS, `${slug}.yaml`))) {
    problemas.unshift({ nivel: "erro", mensagem: `não existe um diagrama chamado "${slug}"` });
  }
  const errosDoArquivo = problemas.filter((p) => p.nivel === "erro").length;
  erros += errosDoArquivo;
  console.log(`${errosDoArquivo ? "✗" : "✓"} ${arquivo}`);
  for (const p of problemas) console.log(`  ${p.nivel}: ${descrever(p)}`);
}

console.log(`${arquivos.length} arquivo(s) de passos, ${erros} erro(s)`);
if (erros) process.exitCode = 1;
