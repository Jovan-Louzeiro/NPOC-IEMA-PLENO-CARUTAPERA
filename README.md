# NPOC — Certificados e conquistas

Aplicação React/TypeScript com API Express, PostgreSQL/Prisma e certificados em Supabase Storage ou em disco local.

## Configuração local

1. Instale Node.js 22 ou superior e execute `npm.cmd install`. Em Linux ou macOS, use `npm` no lugar de `npm.cmd`.
2. Crie `backend/.env` a partir de `backend/.env.example`. Não compartilhe esse arquivo.
3. Configure `DATABASE_URL` e `DIRECT_URL`. No Supabase, use a URL do pooler de transação para a aplicação e a do pooler de sessão para `DIRECT_URL`; no PostgreSQL local, elas podem ser iguais.
4. Configure um `JWT_SECRET` aleatório e exclusivo, com pelo menos 32 caracteres, e `ADMIN_INITIAL_PASSWORD` com uma senha forte de pelo menos 12 caracteres e no máximo 72 bytes.
5. Para usar o Supabase Storage, configure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` e `SUPABASE_BUCKET` para um bucket **privado**. Em desenvolvimento, sem URL e chave, os arquivos ficam no diretório local `backend/uploads`.
6. Execute:

   ```powershell
   npm.cmd run db:generate
   npm.cmd exec -w backend -- prisma migrate deploy
   npm.cmd run db:seed
   npm.cmd run dev
   ```

O frontend abre em `http://localhost:5173` e a API em `http://localhost:3001`. O usuário administrativo inicial é `coordenador`; a senha é o valor configurado em `ADMIN_INITIAL_PASSWORD`. **Cada execução do seed redefine essa senha**. Não execute o seed automaticamente em cada implantação.

Como alternativa ao Supabase para desenvolvimento, `docker compose up -d postgres` inicia um PostgreSQL local com as credenciais de exemplo. Essas credenciais são apenas para desenvolvimento.

Para consultar migrações sem alterá-las: `npm.cmd exec -w backend -- prisma migrate status`. Antes de migrar um banco existente, confirme o destino e faça backup.

## Operação e segurança

- O coordenador pode editar alunos, olimpíadas e conquistas. É possível filtrar conquistas por olimpíada, ano e premiação.
- Cada conquista pode ter uma descrição de até 2.000 caracteres e um certificado PDF, ambos opcionais. A descrição aparece na consulta pública; não inclua informações que não devam ser divulgadas. Em uma edição, deixar o arquivo vazio preserva o certificado existente.
- Para excluir um aluno ou uma olimpíada, primeiro exclua suas conquistas. Isso evita que certificados sejam deixados sem vínculo pelas exclusões em cascata.
- Os certificados são públicos por meio da API; o bucket continua privado. A página pública também mostra nome e turma. **Não publique dados reais sem autorização institucional e análise das exigências aplicáveis à LGPD.**
- O login limita tentativas por instância. Em implantação com múltiplas instâncias, configure limitação compartilhada também no proxy ou provedor.
- Em produção, `JWT_SECRET`, Supabase Storage e `FRONTEND_ORIGIN` são obrigatórios. As URLs e a chave de serviço ficam exclusivamente no backend. Configure HTTPS.
- Falhas de exclusão ou limpeza de arquivos são reportadas; mantenha monitoramento de logs e confira o bucket se uma operação informar limpeza incompleta.
- Banco e armazenamento são serviços independentes: uma interrupção durante uma operação pode exigir reconciliação manual com os backups.

## Build, testes e publicação

Execute `npm.cmd run build` e `npm.cmd test` na raiz. Os testes da API usam simulações e não modificam o banco ou bucket configurados; faça também uma homologação ponta a ponta com dados de teste autorizados.

## Enviar ao GitHub

Crie um repositório vazio no GitHub, preferencialmente privado, e revise `git status --short` antes de incluir arquivos. O `.gitignore` exclui arquivos de ambiente, uploads, PDFs e alguns formatos de backup. Guarde todos os backups e dados reais fora do repositório: por exemplo, um dump `.sql` não é bloqueado automaticamente. Os arquivos `.env.example` contêm apenas valores de exemplo e podem ser versionados.

Na raiz do projeto, depois de conferir os arquivos:

```powershell
git add .
git status --short
git commit -m "Versão inicial"
git remote add origin URL_DO_REPOSITORIO
git push -u origin main
```

Substitua `URL_DO_REPOSITORIO` pela URL do repositório criado. Se o diretório ainda não for um repositório Git, execute `git init -b main` antes desses comandos.

## Publicação no Render

Para publicar, por exemplo no Render:

1. Envie o projeto para um repositório privado, sem o `.env`. Configure um serviço Node a partir da raiz com instalação das dependências de desenvolvimento, build `npm run db:generate && npm run build` e start `npm run start -w backend`.
2. Defina no backend `NODE_ENV=production`, `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET` e `FRONTEND_ORIGIN` (a origem HTTPS exata do frontend, sem barra final). `PORT` é fornecida pelo provedor.
3. Aplique migrações de forma controlada com `npm exec -w backend -- prisma migrate deploy`; não execute o seed automaticamente.
4. Publique `frontend/dist` como site estático após `npm run build -w frontend`, definindo `VITE_API_URL` como a URL HTTPS da API no momento do build. Configure uma regra de rewrite de todas as rotas do frontend para `/index.html`.
5. Verifique login, autorização, cadastro, alteração, exclusão e visualização/download de um PDF de teste antes da entrada em produção.

Na Vercel, configure `frontend` como Root Directory. O arquivo `frontend/vercel.json` encaminha as rotas do React para `index.html`.

## Backup e migração

Os backups do banco e do bucket são independentes. Pause alterações durante a coleta para manter os dois conjuntos consistentes, proteja as cópias e teste a restauração em ambiente isolado.

- Use as ferramentas do provedor ou `pg_dump -Fc -f backup.dump` com as variáveis de conexão `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` e `PGPASSWORD` configuradas com segurança. Restaure com `pg_restore` em outro PostgreSQL compatível. Não coloque senhas em comandos compartilhados.
- Para copiar o bucket Supabase, configure o backend e execute na raiz:

  ```powershell
  npm.cmd run storage:transfer -- backup C:\Backups\npoc-certificados
  ```

  O diretório final não pode existir; seu diretório pai deve existir. As chaves relativas são preservadas. Uma falha pode deixar uma cópia parcial, que não deve ser tratada como backup completo.
- Para restaurar em um **bucket vazio**, configure a conexão de destino e execute `npm.cmd run storage:transfer -- restore C:\Backups\npoc-certificados`. Arquivos existentes não são sobrescritos; qualquer erro interrompe o processo e pode deixar uma restauração parcial.
- Para armazenamento local, copie separadamente o diretório configurado em `LOCAL_UPLOAD_DIR`, preservando seus nomes. Em todos os casos, confirme que as chaves do banco correspondem aos arquivos restaurados.
