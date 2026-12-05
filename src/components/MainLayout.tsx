
import { Grid } from "@mui/material";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import { FC, lazy, ReactElement, Suspense } from "react";
import { useLocation } from "react-router-dom";

import { routes } from "../routes";

import { AuthProvider } from "./common/AuthProvider";
import { MainNav } from "./common/MainNav";
import MainRoutes from "./MainRoutes";

import "../styles/global.css"

const fullScreenPages: string[] = [routes.signIn, routes.signUp];

// Development-only pages (/dev/components, the Varsity Heritage component demo). import.meta.env.DEV is false in
// production builds, so the import below is dropped from the bundle.
const DevRoutes = import.meta.env.DEV ? lazy(() => import("../dev/DevRoutes")) : null;

const MainLayout: FC = (): ReactElement => {
  const { pathname } = useLocation();
  const fullScreenPage = () => fullScreenPages.find((page) => page === pathname);

  if (DevRoutes && pathname.startsWith("/dev/")) {
    return (
      <Suspense fallback={null}>
        <DevRoutes />
      </Suspense>
    );
  }

  if (fullScreenPage()) {
    return (
      <AuthProvider>
        <MainRoutes />
      </AuthProvider>);
  }

  return (
    <AuthProvider>
      <Box
        sx={{
          backgroundImage: "url(/assets/cool-background.svg)",
          backgroundRepeat: "no-repeat",
          backgroundSize: "cover",
        }}
      >
        <MainNav />
        <Grid
          container
          spacing={0}
          direction="column"
          alignItems="center"
          justifyContent="center"
          sx={{ minHeight: "calc(100vh - 65px)" }}
        >
          <Container maxWidth="xl">
            <MainRoutes />
          </Container>
        </Grid>
      </Box>
    </AuthProvider>
  );
};

export default MainLayout;
