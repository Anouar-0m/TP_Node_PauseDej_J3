import http from "node:http";
const serveur = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost:3001");
  console.log(req.method, url.pathname, url.searchParams.get("name"));

  if (url.pathname !== "/") {
    res.writeHead(404, {
      "content-type": "application/json; charset=utf-8",
    });
    res.end(JSON.stringify({ erreur: "Page non trouvée" }));
    return;
  }
  res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
  res.end(
    JSON.stringify({
      message: `Bonjour ${url.searchParams.get("name") || "Campus"}`,
    }),
  );
});
serveur.listen(3001, () => console.log("HTTP natif : 3001"));
