export class AuthController {
  constructor(service) {
    this.service = service;
  }

  register = async (req, res) => {
    const user = await this.service.register(req.body);
    res.status(201).json(user);
  };

  login = async (req, res) => {
    const session = await this.service.login(req.body);
    res.json(session);
  };
}
