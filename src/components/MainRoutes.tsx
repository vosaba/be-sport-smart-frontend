import { FC, lazy, ReactElement, Suspense } from "react";
import { Route, Routes } from "react-router-dom";

import { PendingStampsSync } from "../features/scorecard/PendingStampsSync";
import { ScorecardPage } from "../features/scorecard/ScorecardPage";
import { StandingsPage } from "../features/standings/StandingsPage";
import { NotFoundPage } from "../features/states/NotFoundPage";
import { SignPage } from "../pages/SignPage";
import SportManagerPage from "../pages/SportManager";
import { routes } from "../routes";
import { AthleteSync } from "../routing/AthleteSync";
import { ComingSoon } from "../routing/ComingSoon";
import { DocumentTitle } from "../routing/DocumentTitle";
import { AthletePage, EvaluationRedirect, FamilyWidePage, LandingRedirect } from "../routing/guards";

import { SignInForm } from "./account/SignInForm";
import { SignUpForm } from "./account/SignUpForm";

// /dev/athletes (G4-C3): the parent's athletes with Edit and Add, inside the shell, until Family (G4-C5) replaces it.
const AthleteEditorDevPage = import.meta.env.DEV ? lazy(() => import("../features/family/athletes/AthleteEditorDevPage")) : null;

// Routes for pages not built yet show a "Coming soon" placeholder in development builds only; production builds
// answer them with the 404 page (01-base B3b item 4).
const soon = (page: string, chunk: string, athletePage = false): ReactElement =>
  import.meta.env.DEV ? <ComingSoon page={page} chunk={chunk} athletePage={athletePage} /> : <NotFoundPage />;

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
        <Route path={routes.growth} element={<AthletePage>{soon("Growth", "G3", true)}</AthletePage>} />

        {/* Family-wide pages. */}
        <Route path={routes.family} element={<FamilyWidePage needsAthletes>{soon("Family", "G4")}</FamilyWidePage>} />
        <Route path={routes.combineDay} element={<FamilyWidePage>{soon("CombineDay", "G5")}</FamilyWidePage>} />

        {/* Public pages. */}
        <Route path={routes.sport} element={soon("SportPage", "G2")} />
        <Route path={routes.shared} element={soon("SharedCard", "G6")} />
        <Route path={routes.signIn} element={<SignPage><SignInForm/></SignPage>} />
        <Route path={routes.signUp} element={<SignPage><SignUpForm/></SignPage>} />
        <Route path={routes.forgotPassword} element={soon("ForgotPassword", "G6")} />
        <Route path={routes.terms} element={soon("Terms", "G6")} />
        <Route path={routes.privacy} element={soon("Privacy", "G6")} />
        <Route path={routes.unsubscribe} element={soon("Unsubscribe", "G5")} />

        {/* Staff pages. */}
        <Route path={routes.sportScoreData} element={<SportManagerPage/>} />
        <Route path={routes.adminCombineDay} element={soon("CombineDayAdmin", "G5")} />

        {AthleteEditorDevPage && (
          <Route path="/dev/athletes" element={<Suspense fallback={null}><AthleteEditorDevPage /></Suspense>} />
        )}

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  );
};

export default MainRoutes;
