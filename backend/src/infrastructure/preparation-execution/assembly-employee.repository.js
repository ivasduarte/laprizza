import AssemblyEmployee from './assembly-employee.model.js';
import { createReservationRepository } from './reservation.repository.js';

/**
 * The key is the employee id alone, without the kitchen configuration: an execution only keeps
 * that id, and an assembly stays open when another configuration becomes active.
 */
export const { reserve, findHolder, takeOver, cancel, release } = createReservationRepository(
  AssemblyEmployee,
  (employeeId) => employeeId,
);
