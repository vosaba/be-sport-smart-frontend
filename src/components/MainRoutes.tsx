import { FC, ReactElement } from "react";
import { Navigate, Route, Routes } from "react-router-dom";

import { CombineDayPage } from "../features/combine-day/CombineDayPage";
import { CombineDaySync } from "../features/combine-day/CombineDaySync";
import { CombineDayAdminPage } from "../features/combine-day/staff/CombineDayAdminPage";
import { FamilyPage } from "../features/family/FamilyPage";
import { GrowthPage } from "../features/growth/GrowthPage";
import { signInPath } from "../features/guest/guestLinks";
import { PendingStampsSync } from "../features/scorecard/PendingStampsSync";
import { ScorecardPage } from "../features/scorecard/ScorecardPage";
import { sportDetailPanel } from "../features/sport/panelSlot";
import { SportPublicPage } from "../features/sport/SportPublicPage";
import { StandingsPage } from "../features/standings/StandingsPage";
import { NotFoundPage } from "../features/states/NotFoundPage";
import { useAccountKind } from "../hooks/useAccountKind";
import { ForgotPasswordPage } from "../pages/ForgotPasswordPage";
import { LandingPage } from "../pages/LandingPage";
import { PrivacyPage } from "../pages/legal/PrivacyPage";
import { TermsPage } from "../pages/legal/TermsPage";
import { SharedCardPage } from "../pages/SharedCardPage";
import { SignPage } from "../pages/SignPage";
import SportManagerPage from "../pages/SportManager";
import { UnsubscribePage } from "../pages/UnsubscribePage";
import { routes } from "../routes";
import { AthleteSync } from "../routing/AthleteSync";
import { ComingSoon } from "../routing/ComingSoon";
import { DocumentTitle } from "../routing/DocumentTitle";
import { AthletePage, EvaluationRedirect, FamilyWidePage, LandingRedirect } from "../routing/guards";

import { SignInForm } from "./account/SignInForm";
import { SignUpForm } from "./account/SignUpForm";

// Routes for pages not built yet show a "Coming soon" placeholder in development builds only; production builds
// answer them with the 404 page (01-base B3b item 4).
const soon = (page: string, chunk: string, athletePage = false): ReactElement =>
  import.meta.env.DEV ? <ComingSoon page={page} chunk={chunk} athletePage={athletePage} /> : <NotFoundPage />;

/** /family: the Family page (G4-C5) for parents; a guest goes to sign in and comes back here (G6-C3). */
const FamilyRoute: FC = (): ReactElement => (
  useAccountKind() === "guest" ? <Navigate to={signInPath(routes.family)} replace /> : <FamilyPage />
);

const MainRoutes: FC = (): ReactElement => {
  return (
    <>
      <AthleteSync />
      <CombineDaySync />
      <PendingStampsSync />
      <DocumentTitle />
      <Routes>
        {/* A guest sees the landing page (G6-C4); a signed-in visitor goes to their page. */}
        <Route path={routes.home} element={<LandingRedirect landing={<LandingPage />} />} />
        <Route path={routes.evaluation} element={<EvaluationRedirect />} />

        {/* Athlete pages. A guest's card (G6-C3) is the current athlete here, like a parent's. */}
        <Route path={routes.scorecard} element={<AthletePage><ScorecardPage /></AthletePage>} />
        {/* Standings (G2-C3) with the sport detail (G2-C4: beside, over the list, or a full page); C5 adds the compare view. */}
        <Route path={routes.standings} element={<AthletePage><StandingsPage panel={sportDetailPanel} /></AthletePage>} />
        <Route path={routes.standingsSport} element={<AthletePage><StandingsPage panel={sportDetailPanel} /></AthletePage>} />
        {/* Growth (G3-C3); a guest sees projected height for real and the rest as samples (G6-C3). */}
        <Route path={routes.growth} element={<AthletePage><GrowthPage /></AthletePage>} />

        {/* Family-wide pages. */}
        <Route path={routes.family} element={<FamilyWidePage needsAthletes><FamilyRoute /></FamilyWidePage>} />
        <Route path={routes.combineDay} element={<FamilyWidePage><CombineDayPage /></FamilyWidePage>} />

        {/* Public pages. */}
        {/* The public sport page (G2-C6): no account, no child. */}
        <Route path={routes.sport} element={<SportPublicPage />} />
        <Route path={routes.shared} element={<SharedCardPage />} />
        <Route path={routes.signIn} element={<SignPage kind="signIn"><SignInForm/></SignPage>} />
        <Route path={routes.signUp} element={<SignPage kind="signUp"><SignUpForm/></SignPage>} />
        <Route path={routes.forgotPassword} element={<ForgotPasswordPage />} />
        <Route path={routes.terms} element={<TermsPage />} />
        <Route path={routes.privacy} element={<PrivacyPage />} />
        {/* The email unsubscribe link (G5-C4): full screen, works without signing in. */}
        <Route path={routes.unsubscribe} element={<UnsubscribePage />} />

        {/* Staff pages. */}
        <Route path={routes.sportScoreData} element={<SportManagerPage/>} />
        <Route path={routes.adminCombineDay} element={<CombineDayAdminPage />} />

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  );
};

export default MainRoutes;
