import { randomUUID } from 'node:crypto';

/** Fields returned by the API. Idempotency-Keys and request hashes are never returned. */
const AMENDMENT_FIELDS = [
  'id',
  'status',
  'reason',
  'requestedBy',
  'createdAt',
  'correlationId',
  'baseActivePlanId',
  'kitchenConfigurationId',
  'horizonSeconds',
  'algorithm',
  'availabilityChanges',
  'revisionPlanId',
  'revisionPlan',
  'confirmable',
  'comparison',
  'supersedesAtPreview',
  'wouldSupersede',
  'warnings',
  'changesRecordedAt',
  'confirmedAt',
  'confirmedBy',
  'supersededPlanIds',
];

export function toAmendmentDto(amendment) {
  return Object.fromEntries(
    AMENDMENT_FIELDS.filter((field) => amendment[field] !== undefined).map((field) => [
      field,
      amendment[field],
    ]),
  );
}

export async function getMissingWork(_req, res, next, service) {
  try {
    res.json(await service.getMissingWork());
  } catch (err) {
    next(err);
  }
}

export async function list(req, res, next, service) {
  try {
    const amendments = await service.listAmendments(req.amendmentFilters);
    res.json(amendments.map(toAmendmentDto));
  } catch (err) {
    next(err);
  }
}

export async function getById(req, res, next, service) {
  try {
    res.json(toAmendmentDto(await service.getAmendment(req.params.amendmentId)));
  } catch (err) {
    next(err);
  }
}

/** 201 with the preview; 200 with the same amendment when the request is retried. */
export async function create(req, res, next, service) {
  try {
    const { amendment, created } = await service.createAmendment({
      ...req.amendment,
      userId: req.principal.userId,
      idempotencyKey: req.idempotencyKey,
      correlationId: randomUUID(),
    });
    if (created) res.location(`${req.baseUrl}/amendments/${amendment.id}`);
    res.status(created ? 201 : 200).json(toAmendmentDto(amendment));
  } catch (err) {
    next(err);
  }
}

/** 200 with the confirmed amendment, also when the same request is retried. */
export async function confirm(req, res, next, service) {
  try {
    const amendment = await service.confirmAmendment({
      amendmentId: req.params.amendmentId,
      expectedActivePlanId: req.confirmation.expectedActivePlanId,
      userId: req.principal.userId,
      idempotencyKey: req.idempotencyKey,
    });
    res.json(toAmendmentDto(amendment));
  } catch (err) {
    next(err);
  }
}
