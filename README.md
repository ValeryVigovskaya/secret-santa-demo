# Тайный Санта

Рабочая версия из ветки `agree_vers`. По адресу `/` открывается открытка. Регистрация открыта до конца 11 декабря 2026 года по Москве.

## Образ

Образ собирается из этого Dockerfile. Он отдаёт открытку и API на порту 2222. Подставьте адрес своего реестра и тег. Для публикации войдите в реестр с помощью `docker login`.

```sh
docker build -t registry.example.com/team/secret-santa:agree-vers .
docker push registry.example.com/team/secret-santa:agree-vers
```

## Запуск в Playground

На площадке должна существовать сеть `dept-tools_playground`. Traefik направляет запросы к единственному сервису `app`. Docker Compose загружает уже опубликованный образ.

1. Скопируйте `.env.example` в `.env` и укажите адрес существующего образа в `SANTA_IMAGE`.
2. Задайте свободное имя стенда в `STAND_NAME`. Значения `STAND_TTL_MINUTES` и `STAND_STARTED_AT` задайте по правилам площадки. Если стенд нужен до жеребьёвки, срок его жизни должен покрывать период регистрации.
3. Если реестр закрытый, войдите в него на хосте. Запустите сервис.

```sh
docker compose -f docker-compose.yml pull
docker compose -f docker-compose.yml up -d --wait
docker compose -f docker-compose.yml logs --tail=80 app
```

Откройте `http://<STAND_NAME>.playground.gaz16.dev/`. Конфигурация использует entrypoint `web`. SQLite хранится в именованном томе `agree-registration-v1`, с префиксом проекта Compose. Новая база создаётся пустой. Дедлайн записывается при первом старте. Запуски одного рабочего стенда должны использовать одно и то же имя проекта Compose для доступа к его базе.
