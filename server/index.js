import app from "./app.js";

// PORT and HOST may be set to run a second copy (for example against a copy of the data).
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST;

const onListen = () => console.log(`Countdown app on http://${HOST || "localhost"}:${PORT}`);
if (HOST) app.listen(PORT, HOST, onListen);
else app.listen(PORT, onListen);
