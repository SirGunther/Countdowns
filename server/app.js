import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import swaggerUi from "swagger-ui-express";

import crudApi from "./crudApi.js";
import notesApi from "./notesApi.js";
import eventTypesApi from "./eventTypesApi.js";
import swaggerSpec from "./swagger.js";

const app = express();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
app.use(express.static(path.join(__dirname, "../public")));

app.use(express.json());

app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

app.use("/api/events", crudApi);
app.use("/api/notes", notesApi);
app.use("/api/event-types", eventTypesApi);

export default app;
