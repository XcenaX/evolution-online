# Эволюция Online — заметки для Claude

Браузерная версия настольной игры «Эволюция» («Правильные игры»). Приватный проект: в открытый доступ со сканами
и текстами карт не выкладывать. Стек и подходы — как в соседнем проекте `G:\WORK\ЭСБМ`.

## Где что
- `docs/PLAN.md` — план по этапам и открытые вопросы; `docs/RULES.md` — правила базы так, как их понимает движок,
  и принятые трактовки (⚖️).
- `packages/engine` — детерминированный движок: `createGame`, `apply(state, intent)`, `legalActions`, `viewFor`.
  Карты/свойства — `src/content.ts`, правила-запросы — `src/rules.ts`, фазы и интенты — `src/game.ts`.
  Тесты — `packages/engine/test` (хелперы стола — `harness.ts`).
- `packages/bots` — random/heuristic боты, `pnpm sim`.
- `apps/web` — React + Vite + zustand, партия против ботов (движок в браузере) или онлайн (`src/source/online.ts`, лобби — `src/online/`).
- `apps/server` — Fastify + socket.io, комнаты по коду, авторитетная игра, боты и таймеры на сервере, комнаты в `data/runtime/rooms/*.json`. Протокол сокетов — `packages/protocol/src/net.ts`.
- `data/source` — сканы правил и фанатское «+83 свойства»; `data/fan83/fan83.json` — оно же в JSON.

## Команды
- `pnpm install`, `pnpm test`, `pnpm typecheck`, `pnpm build:web`, `pnpm dev` (сервер :3200 + клиент :5200), `pnpm dev:server`, `docker compose up -d --build` (всё на :3200).
- `pnpm sim -- --games 500 --players 2-8 --bots heuristic,random --check`.

## Правила работы
- Тексты интерфейса — по-русски, коротко. Комментарии в коде — по-английски.
- Любое изменение правил — сначала тест, потом код; трактовку записать в `docs/RULES.md`.
- Арт карт — из сканов правил (решение Влада 2026-10-27): иллюстрации свойств и ящерица рубашки вырезаются
  `tools/extract_card_art.py` в `apps/web/public/cards/`. Проект закрытый — наружу не выкладывать.
- Коммиты небольшими шагами; сообщение заканчивать строкой
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
