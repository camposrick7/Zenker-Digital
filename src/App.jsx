import { Analytics } from '@vercel/analytics/react'
import Header from './components/Header.jsx'
import Footer from './components/Footer.jsx'
import WhatsAppFloat from './components/WhatsAppFloat.jsx'
import Hero from './sections/Hero.jsx'
import About from './sections/About.jsx'
import Services from './sections/Services.jsx'
import Portfolio from './sections/Portfolio.jsx'
import Process from './sections/Process.jsx'
import WhyZenker from './sections/WhyZenker.jsx'
import CallToAction from './sections/CallToAction.jsx'
import Contact from './sections/Contact.jsx'

export default function App() {
  return (
    <>
      <a href="#conteudo" className="skip-link">Pular para o conteúdo</a>
      <Header />
      <main id="conteudo">
        <Hero />
        <About />
        <Services />
        <Portfolio />
        <Process />
        <WhyZenker />
        <CallToAction />
        <Contact />
      </main>
      <Footer />
      <WhatsAppFloat />
      <Analytics />
    </>
  )
}
