import { useEffect, useState } from "react";
import Landing from "../Landing";
import HowItWorksPage from "./HowItWorksPage";
import PricingPage from "./PricingPage";
import ProductPage from "./ProductPage";
import PublicLayout from "./PublicLayout";

const pages = {
  home: Landing,
  product: ProductPage,
  "how-it-works": HowItWorksPage,
  pricing: PricingPage,
};
const titles = {
  home: "LedgerAI — AI invoice checking for GST businesses",
  product: "Product · LedgerAI",
  "how-it-works": "How it works · LedgerAI",
  pricing: "Pricing · LedgerAI",
};

// Public pages live at #/product, #/how-it-works and #/pricing so links can be shared and Back works.
const pageFromHash = () => {
  const id = window.location.hash.replace(/^#\/?/, "");
  return pages[id] ? id : "home";
};

export default function PublicSite({ goApp, goSupplier, goLogin }) {
  const [page, setPage] = useState(pageFromHash);

  useEffect(() => {
    const onHashChange = () => setPage(pageFromHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    document.title = titles[page];
    window.scrollTo(0, 0);
  }, [page]);

  const go = (id) => {
    window.location.hash = id === "home" ? "/" : `/${id}`;
  };

  const Page = pages[page];
  return (
    <PublicLayout page={page} go={go} goApp={goApp} goLogin={goLogin}>
      <Page go={go} goApp={goApp} goSupplier={goSupplier} />
    </PublicLayout>
  );
}
