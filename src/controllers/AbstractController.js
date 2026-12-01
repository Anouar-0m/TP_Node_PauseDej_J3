export class AbstractController {
  newId = (tableau) => {
    const ids = tableau.map((p) => p.id);
    return Math.max(0, ...ids) + 1;
  };
}
