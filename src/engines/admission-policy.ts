import { DomainValidationError } from '@/lib/http/api';

export function validateAdmissionReview(input: { status: string; maker: unknown; reviewer: string; decision: 'approve' | 'reject'; documentsVerified: boolean; score?: number }) {
  if (input.status !== 'submitted') throw new DomainValidationError('Only submitted applications can be reviewed.', 'ADMISSION_STATE_INVALID', 409);
  if (typeof input.maker !== 'string' || !input.maker) throw new DomainValidationError('Maker identity is missing; manual remediation required.', 'ADMISSION_MAKER_MISSING', 409);
  if (input.maker === input.reviewer) throw new DomainValidationError('Maker cannot review their own application.', 'ADMISSION_SELF_REVIEW', 403);
  if (input.decision === 'approve' && (!input.documentsVerified || input.score === undefined || !Number.isFinite(input.score) || input.score < 0 || input.score > 100)) {
    throw new DomainValidationError('Verified documents and a valid placement score are required.', 'ADMISSION_EVIDENCE_REQUIRED');
  }
  return input.decision === 'approve' ? 'approved' : 'rejected';
}

export function validateEnrollmentEligibility(admission: { tenantId: string; status: string; documentsVerified: string; programCode: string }, cohort: { tenantId: string; status: string }, programCode: string) {
  if (admission.tenantId !== cohort.tenantId) throw new DomainValidationError('Application and cohort must belong to the same tenant.', 'ENROLLMENT_TENANT_MISMATCH', 403);
  if (admission.status !== 'approved' || admission.documentsVerified !== 'verified') throw new DomainValidationError('Approved application with verified documents required.', 'ADMISSION_NOT_APPROVED', 409);
  if (cohort.status !== 'open') throw new DomainValidationError('Cohort must be open for enrollment.', 'COHORT_NOT_OPEN', 409);
  if (admission.programCode !== programCode) throw new DomainValidationError('Application program does not match cohort program.', 'PROGRAM_MISMATCH', 409);
}
