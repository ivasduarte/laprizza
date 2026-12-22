import * as customersService from '../../application/customers/customers.service.js';

/**
 * Handles the request to list customers, optionally filtered by `req.query.search`.
 *
 * @param {import('express').Request} req - The Express request object.
 * @param {import('express').Response} res - The Express response object.
 * @param {import('express').NextFunction} next - The Express next middleware function.
 * @param {Object} [customersRepository] - The injected repository for customer-related database operations.
 */
export const list = async (req, res, next, customersRepository) => {
  try {
    const customers = await customersService.listCustomers(req.query, customersRepository);
    res.status(200).json(customers);
  } catch (err) {
    next(err);
  }
};

/**
 * Handles the request to create a new customer.
 *
 * @param {import('express').Request} req - The Express request object, containing the customer details in `req.body`.
 * @param {import('express').Response} res - The Express response object.
 * @param {import('express').NextFunction} next - The Express next middleware function.
 * @param {Object} [customersRepository] - The injected repository for customer-related database operations.
 * @param {{ isValidMatch: (postalCode: string, city: string) => Promise<boolean> }} postalCodeValidator - The injected postal code validator.
 */
export const create = async (req, res, next, customersRepository, postalCodeValidator) => {
  try {
    const newCustomer = await customersService.createCustomer(
      req.body,
      customersRepository,
      postalCodeValidator,
    );
    res.status(201).json(newCustomer);
  } catch (err) {
    next(err);
  }
};

/**
 * Handles the request to retrieve a specific customer by their ID.
 *
 * @param {import('express').Request} req - The Express request object, containing the customer ID in `req.params.id`.
 * @param {import('express').Response} res - The Express response object.
 * @param {import('express').NextFunction} next - The Express next middleware function.
 * @param {Object} [customersRepository] - The injected repository for customer-related database operations.
 */
export const getById = async (req, res, next, customersRepository) => {
  try {
    const customer = await customersService.getCustomerById(req.params.id, customersRepository);
    res.status(200).json(customer);
  } catch (err) {
    next(err);
  }
};

/**
 * Creates the customer record of the signed-in Customer account and links it (self-service).
 * The e-mail is the one of the account; it is never taken from the body.
 */
export const createMe = async (req, res, next, deps) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.status(201).json(await customersService.createOwnCustomer(req.user, req.body, deps));
  } catch (err) {
    next(err);
  }
};

/**
 * The signed-in customer updates their own phone number and/or address (self-service).
 * The record is always the one linked to the session; an id in the request is never used.
 */
export const updateMe = async (req, res, next, deps) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.status(200).json(await customersService.updateOwnCustomer(req.user, req.body, deps));
  } catch (err) {
    next(err);
  }
};

export const getMe = async (req, res, next, customersRepository) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.status(200).json(await customersService.getOwnCustomer(req.user, customersRepository));
  } catch (err) {
    next(err);
  }
};

/**
 * Handles the request to update an existing customer.
 *
 * @param {import('express').Request} req - The Express request object, containing the customer ID in `req.params.id` and the update data in `req.body`.
 * @param {import('express').Response} res - The Express response object.
 * @param {import('express').NextFunction} next - The Express next middleware function.
 * @param {Object} [customersRepository] - The injected repository for customer-related database operations.
 * @param {{ isValidMatch: (postalCode: string, city: string) => Promise<boolean> }} postalCodeValidator - The injected postal code validator.
 */
export const update = async (req, res, next, customersRepository, postalCodeValidator) => {
  try {
    const updatedCustomer = await customersService.updateCustomer(
      req.params.id,
      req.body,
      customersRepository,
      postalCodeValidator,
    );
    res.status(200).json(updatedCustomer);
  } catch (err) {
    next(err);
  }
};
