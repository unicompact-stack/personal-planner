# Как агент сам работает с GitHub (без участия пользователя)

Адаптировано из BossYoki `КАК-ПРАВИТЬ-GITHUB.md`. Нужно новым сессиям: если задача про GitHub —
делай сам через токен из `.env`, пользователь ничего подтверждать не должен.

## Главное
- Токен живёт в `.env` → `GITHUB_TOKEN`. Значение **никогда не печатать**, только имя переменной.
- Аккаунт (проверено): `unicompact-stack`. Права токена: `repo, workflow` — хватает на
  создание репозитория, push, Actions, Pages.
- На этой машине git есть (`git 2.55`). Значит можно и через git, и через REST API.
  Проще всего: `curl` / Python `urllib` с токеном (не хранить токен в истории команд).

## Рецепты (REST API)
Токен брать из `.env`, подставлять в заголовок `Authorization: token <TOKEN>`.
- Проверить токен: `GET https://api.github.com/user` → `login`.
- Создать репозиторий: `POST https://api.github.com/user/repos` `{"name":"<repo>","private":false,"auto_init":false}`.
- Прочитать файл: `GET .../repos/OWNER/REPO/contents/<path>?ref=main` → `content`(base64) и `sha`.
- Записать/обновить файл: `PUT .../contents/<path>` `{"message","content"(base64),"sha"?, "branch":"main"}`.
  Для нового файла `sha` не нужен; для правки — обязателен `sha`.
- Включить Pages: `POST .../repos/OWNER/REPO/pages` `{"source":{"branch":"main","path":"/root"}}`
  (если 409 — Pages уже включены). Для workflow-деплоя используем Actions Pages (build_type=workflow).

## Порядок действий (создать репо и задеплоить сайт)
1. Прочитать `GITHUB_TOKEN` из `.env` (значение не выводить).
2. `POST /user/repos` → создать `personal-planner` (без auto_init).
3. Локально `git init && git add -A && git commit`, remote `https://<token>@github.com/unicompact-stack/personal-planner.git`, `git push -u origin main`.
   (токен только в remote URL на время операции, не в фалах.)
4. Включить Pages: `POST /repos/.../pages` (build_type=workflow). Готово — `.github/workflows/deploy.yml`
   сработает на push и опубликует сайт на `https://unicompact-stack.github.io/personal-planner/`.
5. Проверить: `GET /repos/.../actions/runs` → последний run; сайт открывается.

## Проверка результата
- `GET /repos/unicompact-stack/personal-planner` → 200.
- `GET /repos/.../actions/runs?per_page=1` → `status: completed, conclusion: success`.
- Открыть `https://unicompact-stack.github.io/personal-planner/` — приложение грузится.

## Безопасность
- Токен — только `.env` (в `.gitignore`). В документах — только имя переменной.
- `.env` в репозиторий не попадает.
- Если токен засветился в отслеживаемом файле — отозвать на github.com/settings/tokens и создать новый.