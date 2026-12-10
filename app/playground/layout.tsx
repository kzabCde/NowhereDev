import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

export default function PlaygroundLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Navbar />
      <main id="main-content" className="mx-auto min-h-screen w-full max-w-7xl px-4 sm:px-6 pb-20 pt-28 lg:px-10 lg:pt-36">
        {children}
      </main>
      <Footer />
    </>
  );
}
