// Confere os arquivos de passos. Roda antes do "next build", e um erro barra a publicação.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import { listarAnimacoes } from "../app/lib/dobras/arquivos";
import { descrever } from "../app/lib/dobras/leitor";
import { montarRoteiro } from "../app/lib/dobras/roteiro";

const DIAGRAMAS = path.join(process.cwd(), "src/content/diagrams");

const arquivos = listarAnimacoes();
let erros = 0;

for (const { slug, arquivo } of arquivos) {
  const { roteiro, problemas } = montarRoteiro(readFileSync(arquivo, "utf8"));
  const diagrama = path.join(DIAGRAMAS, `${slug}.yaml`);
  const nome = path.basename(arquivo);
  if (!existsSync(diagrama)) {
    problemas.unshift({ nivel: "erro", mensagem: `não existe um diagrama chamado "${slug}"` });
  } else if (path.basename(parse(readFileSync(diagrama, "utf8"))?.animation ?? "") !== nome) {
    problemas.push({ nivel: "aviso", mensagem: `o campo "Animation" do diagrama não aponta para ${nome}, então ele não aparece no site` });
  }
  if (roteiro?.paraEm) problemas.push({ nivel: "aviso", mensagem: "a animação está incompleta, então ela não aparece na página do modelo" });
  const errosDoArquivo = problemas.filter((p) => p.nivel === "erro").length;
  erros += errosDoArquivo;
  console.log(`${errosDoArquivo ? "✗" : "✓"} ${slug}/${nome}`);
  for (const p of problemas) console.log(`  ${p.nivel}: ${descrever(p)}`);
}

console.log(`${arquivos.length} arquivo(s) de passos, ${erros} erro(s)`);
if (erros) process.exitCode = 1;
