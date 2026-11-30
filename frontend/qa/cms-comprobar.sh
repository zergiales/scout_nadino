#!/usr/bin/env bash
# QA: los .md guardados por Sveltia, ¿dicen lo mismo y pasan tests y build?
node -e '
const {createRequire}=require("module"); const fm=require(process.cwd()+"/node_modules/front-matter");
const fs=require("fs"); const {isDeepStrictEqual}=require("util");
for (const f of fs.readdirSync("/tmp/cms")) {
  const a=fm(fs.readFileSync("src/content/paginas/"+f,"utf8")).attributes;
  const b=fm(fs.readFileSync("/tmp/cms/"+f,"utf8")).attributes;
  const limpio=JSON.parse(JSON.stringify(b).replaceAll(" QAX",""));
  console.log(f, "igual salvo la edición:", isDeepStrictEqual(a,limpio));
  if(!isDeepStrictEqual(a,limpio)) console.log(JSON.stringify(a), "\n", JSON.stringify(limpio));
}'
cp /tmp/cms/*.md src/content/paginas/
npx vitest --run 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E '×|Tests '
rm -rf dist; npm run build > /tmp/b.log 2>&1 && echo "build correcto" || { echo "build FALLA"; tail -20 /tmp/b.log; }
git checkout -q -- src
