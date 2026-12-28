import { AppError } from '../app-error.js';
import { isEmployeeReservationAbandoned } from '../../domain/preparation-execution/assembly-employee.domain.js';
import { ExecutionErrorCode } from '../../domain/preparation-execution/preparation-execution.domain.js';
import * as defaultOrderRepository from '../../infrastructure/orders/order.repository.js';
import * as defaultAssemblyEmployeeRepository from '../../infrastructure/preparation-execution/assembly-employee.repository.js';
import { createReservationService } from './reservation.service.js';

const employeeBusy = (employeeId, workItemId) =>
  new AppError(
    'The assembly employee has another open assembly.',
    409,
    { employeeId, workItemId },
    ExecutionErrorCode.EMPLOYEE_BUSY,
  );

/**
 * BCK17: one employee assembles one pizza at a time, across all orders (ADR-0067). The employee,
 * identified by the resource id, is reserved before the start of the pizza is stored and released
 * after the end of its assembly.
 *
 * @param {{assemblyEmployeeRepository?: object, orderRepository?: object,
 *   clock?: {now: () => Date}, logger?: object}} [deps]
 * @returns {{reserve: Function, cancel: Function, release: Function}} See
 *   createReservationService. The refusal is 409 EMPLOYEE_BUSY.
 */
export function createAssemblyEmployeeService({
  assemblyEmployeeRepository = defaultAssemblyEmployeeRepository,
  orderRepository = defaultOrderRepository,
  clock = { now: () => new Date() },
  logger = console,
} = {}) {
  return createReservationService({
    repository: assemblyEmployeeRepository,
    orderRepository,
    clock,
    logger,
    isAbandoned: isEmployeeReservationAbandoned,
    inUse: employeeBusy,
    nameOf: (employeeId) => `The assembly employee ${employeeId}`,
  });
}
