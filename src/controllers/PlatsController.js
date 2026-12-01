import { AbstractController } from "./AbstractController.js";

export class PlatsController extends AbstractController {
  constructor(service) {
    super();
    this.service = service;
  }

  getAll = (req, res) => {
    const plats = this.service.getAll(req.query.disponible);
    res.json(plats);
  };

  getOneById = (req, res) => {
    const plat = this.service.getOneById(req.params.id);
    res.json(plat);
  };

  createPlat = (req, res) => {
    const storedPlat = this.service.storeOne(req.body);
    res.status(201).json(storedPlat);
  };
}
