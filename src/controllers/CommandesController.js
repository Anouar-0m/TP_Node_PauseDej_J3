export class CommandesController {
  constructor(service) {
    this.service = service;
  }

  getAll = (req, res) => {
    res.json(this.service.getAll());
  };

  getMiennes = (req, res) => {
    res.json(this.service.getMiennes(req.user.id));
  };

  getOneById = (req, res) => {
    const commande = this.service.getOneById(req.params.id, req.user);

    res.json(commande);
  };

  createCommande = (req, res) => {
    const commande = this.service.storeOne(req.body, req.user.id);

    res.status(201).json(commande);
  };
}
