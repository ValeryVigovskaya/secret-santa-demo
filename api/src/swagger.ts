import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import type { NestExpressApplication } from '@nestjs/platform-express';

const require = createRequire(import.meta.url);

export function serveSwagger(app: NestExpressApplication) {
  const http = app.getHttpAdapter();
  const specification = fileURLToPath(new URL('../../docs/admin-openapi.yaml', import.meta.url));
  const assets = {
    'swagger-ui.css': require.resolve('swagger-ui-dist/swagger-ui.css'),
    'swagger-ui-bundle.js': require.resolve('swagger-ui-dist/swagger-ui-bundle.js'),
  };

  for (const [name, file] of Object.entries(assets)) {
    http.get('/swagger/' + name, (_request, response) => response.sendFile(file));
  }

  http.get('/swagger/openapi.yaml', (_request, response) => response.sendFile(specification));
  http.get('/swagger/init.js', (_request, response) => {
    response.type('application/javascript').send(`
      SwaggerUIBundle({
        url: '/swagger/openapi.yaml',
        dom_id: '#swagger-ui',
        validatorUrl: null,
        persistAuthorization: false,
      });
    `);
  });

  http.get('/swagger', (_request, response) => {
    response.type('html').send(`<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Тайный Санта · Swagger</title>
  <link rel="stylesheet" href="/swagger/swagger-ui.css">
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="/swagger/swagger-ui-bundle.js"></script>
  <script src="/swagger/init.js"></script>
</body>
</html>`);
  });
}
