import { Button } from "@/components/ui/button";
import { FileText, Zap, Rocket } from "lucide-react";
import Link from "next/link";
import Image from "next/image";

export default function Home() {
  return (
    <div className="flex flex-col min-h-screen bg-background">
      <header className="container mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2">
          <FileText className="h-8 w-8 text-primary" />
          <span className="text-xl font-bold tracking-tight">PDFEdit.ai</span>
        </Link>
        <Button asChild>
          <Link href="/edit-pdf-v2">Get Started</Link>
        </Button>
      </header>

      <main className="flex-1">
        <section className="py-12 md:py-24 lg:py-32">
          <div className="container mx-auto px-4 sm:px-6 lg:px-8 grid gap-10 lg:grid-cols-2 lg:gap-16">
            <div className="flex flex-col justify-center space-y-4">
              <div className="space-y-2">
                <h1 className="text-3xl font-bold tracking-tighter sm:text-4xl md:text-5xl lg:text-6xl/none font-headline">
                  The Next-Generation PDF Editor
                </h1>
                <p className="max-w-[600px] text-muted-foreground md:text-xl">
                  Open, view, and rotate your PDF documents with blazing speed and crystal-clear quality. A modern, intuitive, and powerful editing experience.
                </p>
              </div>
              <div className="flex flex-col gap-2 min-[400px]:flex-row">
                <Button size="lg" asChild>
                  <Link href="/edit-pdf-v2">
                    Upload PDF
                  </Link>
                </Button>
                <Button size="lg" variant="secondary" asChild>
                  <Link href="https://github.com" target="_blank">
                    Learn More
                  </Link>
                </Button>
              </div>
            </div>
            <div className="flex items-center justify-center">
              <Image 
                src="https://placehold.co/600x400.png" 
                width={600} 
                height={400} 
                alt="PDF Editor Screenshot" 
                data-ai-hint="PDF editor interface"
                className="overflow-hidden rounded-xl object-cover shadow-2xl"
              />
            </div>
          </div>
        </section>

        <section className="py-12 md:py-24 lg:py-32 bg-secondary">
          <div className="container mx-auto px-4 sm:px-6 lg:px-8">
            <div className="mx-auto grid max-w-5xl items-center gap-6 lg:grid-cols-3 lg:gap-12">
              <div className="grid gap-1 text-center">
                <div className="flex justify-center">
                  <div className="bg-primary rounded-full p-3 mb-4">
                    <Rocket className="h-8 w-8 text-primary-foreground" />
                  </div>
                </div>
                <h3 className="text-lg font-bold font-headline">Blazing Speed</h3>
                <p className="text-sm text-muted-foreground">Load and render large PDF files in seconds with our optimized engine and lazy loading.</p>
              </div>
              <div className="grid gap-1 text-center">
                 <div className="flex justify-center">
                  <div className="bg-primary rounded-full p-3 mb-4">
                     <Zap className="h-8 w-8 text-primary-foreground" />
                  </div>
                </div>
                <h3 className="text-lg font-bold font-headline">Crystal-Clear Quality</h3>
                <p className="text-sm text-muted-foreground">High-resolution rendering ensures your documents are always sharp and readable, on any device.</p>
              </div>
              <div className="grid gap-1 text-center">
                 <div className="flex justify-center">
                  <div className="bg-primary rounded-full p-3 mb-4">
                    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-primary-foreground"><path d="m12 19-7-7 7-7"/><path d="m19 12-7 7 7 7"/></svg>
                  </div>
                </div>
                <h3 className="text-lg font-bold font-headline">Flawless Rotation</h3>
                <p className="text-sm text-muted-foreground">Instantly rotate pages without any flickering or layout breaks for a seamless editing flow.</p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="flex flex-col gap-2 sm:flex-row py-6 w-full shrink-0 items-center px-4 md:px-6 border-t">
        <p className="text-xs text-muted-foreground">&copy; 2024 PDFEdit.ai. All rights reserved.</p>
        <nav className="sm:ml-auto flex gap-4 sm:gap-6">
          <Link className="text-xs hover:underline underline-offset-4" href="#">
            Terms of Service
          </Link>
          <Link className="text-xs hover:underline underline-offset-4" href="#">
            Privacy
          </Link>
        </nav>
      </footer>
    </div>
  );
}
