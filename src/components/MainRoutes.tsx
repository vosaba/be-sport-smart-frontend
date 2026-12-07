import { FC, ReactElement } from "react";
import { Route, Routes } from "react-router-dom";

import { FamilyPage } from "../features/family/FamilyPage";
import { GrowthPage } from "../features/growth/GrowthPage";
import { PendingStampsSync } from "../features/scorecard/PendingStampsSync";
import { ScorecardPage } from "../features/scorecard/ScorecardPage";
import { StandingsPage } from "../features/standings/StandingsPage";
import { NotFoundPage } from "../features/states/NotFoundPage";
import { useAccountKind } from "../hooks/useAccountKind";
import { ForgotPasswordPage } from "../pages/ForgotPasswordPage";
import { PrivacyPage } from "../pages/legal/PrivacyPage";
import { TermsPage } from "../pages/legal/TermsPage";
import { SignPage } from "../pages/SignPage";
import SportManagerPage from "../pages/SportManager";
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

/** /family: the Family page (G4-C5) for parents; guests keep the placeholder until G6 decides what they see. */
const FamilyRoute: FC = (): ReactElement => (useAccountKind() === "guest" ? soon("Family", "G6") : <FamilyPage />);

const MainRoutes: FC = (): ReactElement => {
  return (
    <>
      <AthleteSync />
      <PendingStampsSync />
      <DocumentTitle />
      <Routes>
        <Route path={routes.home} element={<LandingRedirect />} />
        <Route path={routes.evaluation} element={<EvaluationRedirect />} />

        {/* Athlete pages. The Scorecard (G1-C4) keeps today's EvaluationDashboard for guests until G6. */}
        <Route path={routes.scorecard} element={<AthletePage><ScorecardPage /></AthletePage>} />
        {/* Standings (G2-C3); C4 adds the sport detail panel, C5 the compare view. */}
        <Route path={routes.standings} element={<AthletePage><StandingsPage /></AthletePage>} />
        <Route path={routes.standingsSport} element={<AthletePage><StandingsPage /></AthletePage>} />
        {/* Growth (G3-C3). A guest before G6's card keeps the placeholder: G6 builds the guest teaser. */}
        <Route path={routes.growth} element={<AthletePage><GrowthPage noAthlete={soon("Growth", "G6", true)} /></AthletePage>} />

        {/* Family-wide pages. */}
        <Route path={routes.family} element={<FamilyWidePage needsAthletes><FamilyRoute /></FamilyWidePage>} />
        <Route path={routes.combineDay} element={<FamilyWidePage>{soon("CombineDay", "G5")}</FamilyWidePage>} />

        {/* Public pages. */}
        <Route path={routes.sport} element={soon("SportPage", "G2")} />
        <Route path={routes.shared} element={soon("SharedCard", "G6")} />
        <Route path={routes.signIn} element={<SignPage kind="signIn"><SignInForm/></SignPage>} />
        <Route path={routes.signUp} element={<SignPage kind="signUp"><SignUpForm/></SignPage>} />
        <Route path={routes.forgotPassword} element={<ForgotPasswordPage />} />
        <Route path={routes.terms} element={<TermsPage />} />
        <Route path={routes.privacy} element={<PrivacyPage />} />
        <Route path={routes.unsubscribe} element={soon("Unsubscribe", "G5")} />

        {/* Staff pages. */}
        <Route path={routes.sportScoreData} element={<SportManagerPage/>} />
        <Route path={routes.adminCombineDay} element={soon("CombineDayAdmin", "G5")} />

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  );
};

export default MainRoutes;
