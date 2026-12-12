import { Container } from "@/components/ui/container";
import { MediaMotion } from "@/components/motion/media-motion";

const technologySlots = [
	{
		title: "Tom dourado e uniforme",
		text: "Uma pele com aparência mais dourada, valorizando sua beleza natural e realçando os contornos do corpo.",
		image: "/images/bronze-up/tom-dourado-uniforme.jpg",
	},
	{
		title: "Realce da beleza e autoestima",
		text: "Uma experiência estética que valoriza sua beleza, proporcionando uma sensação de confiança e bem-estar.",
		image: "/images/bronze-up/realce-beleza-autoestima.jpg",
	},
	{
		title: "Marquinhas personalizadas",
		text: "Um acabamento pensado para valorizar suas curvas e destacar a marquinha de acordo com suas preferências.",
		image: "/images/bronze-up/marquinhas-personalizadas.jpg",
	},
	{
		title: "Experiência de autocuidado",
		text: "Um momento dedicado exclusivamente a você, em um ambiente climatizado, sofisticado e acolhedor.",
		image: "/images/bronze-up/experiencia-autocuidado.jpg",
	},
];

export function SpecialProtocolsSection() {
	return (
		<section id="protocolos-especiais" className="bg-white py-16 sm:py-20 lg:py-24">
			<Container>
				<MediaMotion>
					<div className="text-center">
						<h2 className="font-sans text-[clamp(2rem,4vw,3.4rem)] font-light uppercase tracking-[.02em] text-[#6d6d6d]">
							A marquinha dos sonhos começa aqui
						</h2>
						<p className="mx-auto mt-2 max-w-3xl font-serif text-[clamp(1.05rem,2vw,1.35rem)] italic text-[#d9b18a]">
							Tom dourado e uniforme, marquinha personalizada e um momento só seu.
						</p>
					</div>

					<div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-10">
						{technologySlots.map((slot, index) => (
							<div key={index} className="text-center">
								<div className="group mx-auto aspect-square w-full max-w-[260px] cursor-zoom-in overflow-hidden rounded-full border-2 border-dashed border-[#d6bd91] bg-[#f8f5ef]">
									{slot.image ? (
										<img
											src={slot.image}
											alt={slot.title}
											className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-110"
										/>
									) : null}
								</div>
								{slot.title && (
									<p className="mt-5 text-base font-semibold italic text-[#d5a978]">
										{slot.title}
									</p>
								)}
								{slot.text && (
									<p className="mt-3 text-sm leading-6 text-[#666]">
										{slot.text}
									</p>
								)}
							</div>
						))}
					</div>
				</MediaMotion>
			</Container>
		</section>
	);
}
