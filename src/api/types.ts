// Short names for the generated API types (src/api/schema.ts, `npm run api:types`). Only src/api uses them; the rest
// of the app uses its own types (src/domain/athlete.ts), mapped in the adapters.
import type { components } from './schema';

type S = components['schemas'];

export type AthleteDto = S['AthleteDto'];
export type AthletePlayDto = S['AthletePlayDto'];
export type AthleteSummaryDto = S['AthleteSummaryDto'];
export type AthleteLatestSummaryDto = S['AthleteLatestSummaryDto'];
export type GetAthletesResponse = S['GetAthletesResponse'];
export type CreateAthleteRequest = S['CreateAthleteRequest'];
export type UpdateAthleteRequest = S['UpdateAthleteRequest'];
export type DeleteAthleteRequest = S['DeleteAthleteRequest'];
export type GetAthleteValuesRequest = S['GetAthleteValuesRequest'];
export type AthleteValuesResponse = S['AthleteValuesResponse'];
export type LatestValueDto = S['LatestValueDto'];
export type HistoryValueDto = S['HistoryValueDto'];
export type SaveAthleteValuesRequest = S['SaveAthleteValuesRequest'];
export type EvaluateAthleteRequest = S['EvaluateAthleteRequest'];
export type EvaluateAthleteResponse = S['EvaluateAthleteResponse'];
export type ComputationResultDto = S['ComputationResultDto'];
export type AvailableMeasureDto = S['AvailableMeasureDto'];
export type GetAvailableMeasuresRequest = S['GetAvailableMeasuresRequest'];
export type SportCatalogDto = S['SportCatalogDto'];
export type SportCatalogSportDto = S['SportCatalogSportDto'];
export type SportCatalogPositionDto = S['SportCatalogPositionDto'];
export type SportUseDto = S['SportUseDto'];
export type UserInfoDto = S['UserInfo'];
export type ReseedResponse = S['ReseedResponse'];
export type AccountDto = S['AccountDto'];
export type UpdateProfileRequest = S['UpdateProfileRequest'];
export type ChangePasswordRequest = S['ChangePasswordRequest'];
export type DeleteAccountRequest = S['DeleteAccountRequest'];
export type AccountDataExport = S['AccountDataExport'];
export type RequestPasswordResetRequest = S['RequestPasswordResetRequest'];
export type ResetPasswordRequest = S['ResetPasswordRequest'];

// The read-only link (G6-C5; G6-C6 uses it).
export type AthleteShareLinkStatusDto = S['AthleteShareLinkStatusDto'];
export type CreateAthleteShareLinkRequest = S['CreateAthleteShareLinkRequest'];
export type CreatedAthleteShareLinkDto = S['CreatedAthleteShareLinkDto'];
export type GetSharedAthleteRequest = S['GetSharedAthleteRequest'];
export type SharedAthleteResponse = S['SharedAthleteResponse'];
export type SharedValueDto = S['SharedValueDto'];

/**
 * The body of a refused command (400). Not in the Swagger document: the exception middleware writes it.
 * `code` repeats `errorCode`; `errorData` holds machine-readable details (dates as YYYY-MM-DD). A missing or
 * foreign athlete is a 404 ProblemDetails instead ({ type, title, status, detail }).
 */
export interface ApiErrorBody {
  errorCode?: string;
  code?: string;
  errorMessage?: string;
  errorDetails?: string[];
  detail?: string;
  errorData?: Record<string, string> | null;
}

// Notifications (G5-C3; G5-C4's server source, settings card and unsubscribe page).
export type GetNotificationsResponse = S['GetNotificationsResponse'];
export type NotificationDto = S['NotificationDto'];
export type MarkNotificationsReadRequest = S['MarkNotificationsReadRequest'];
export type NotificationPreferencesDto = S['NotificationPreferencesDto'];
export type ChannelPreferencesDto = S['ChannelPreferencesDto'];
export type UpdateNotificationPreferencesRequest = S['UpdateNotificationPreferencesRequest'];
export type UnsubscribeEmailRequest = S['UnsubscribeEmailRequest'];
export type UnsubscribeEmailResponse = S['UnsubscribeEmailResponse'];

// Combine Day, staff side (G5-C6, G5-C7).
export type StaffCombineDayRequestDto = S['StaffCombineDayRequestDto'];
export type StaffCombineDayTicketDto = S['StaffCombineDayTicketDto'];
export type StaffCombineDayCounts = S['StaffCombineDayCounts'];
export type StaffGetCombineDayRequestsRequest = S['StaffGetCombineDayRequestsRequest'];
export type StaffGetCombineDayRequestsResponse = S['StaffGetCombineDayRequestsResponse'];
export type StaffMarkCombineDayContactedRequest = S['StaffMarkCombineDayContactedRequest'];
export type StaffConfirmCombineDayTicketsRequest = S['StaffConfirmCombineDayTicketsRequest'];
export type StaffCancelCombineDayTicketsRequest = S['StaffCancelCombineDayTicketsRequest'];
export type StaffSaveCombineDayResultsRequest = S['StaffSaveCombineDayResultsRequest'];

// Combine Day, parent side (G5-C5 requests, G5-C7 results; G5-C8's page).
export type CombineDayRequestDto = S['CombineDayRequestDto'];
export type CombineDayTicketDto = S['CombineDayTicketDto'];
export type CombineDayTicketResultsDto = S['CombineDayTicketResultsDto'];
export type CombineDayResultValueDto = S['CombineDayResultValueDto'];
export type GetCombineDayRequestsResponse = S['GetCombineDayRequestsResponse'];
export type CreateCombineDayRequestRequest = S['CreateCombineDayRequestRequest'];
export type AskCombineDayRescheduleRequest = S['AskCombineDayRescheduleRequest'];
export type CancelCombineDayTicketsRequest = S['CancelCombineDayTicketsRequest'];
