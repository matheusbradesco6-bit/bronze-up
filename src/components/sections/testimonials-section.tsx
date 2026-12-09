"use client";

import { useRef, useState } from "react";

import { Container } from "@/components/ui/container";
import { SectionShell } from "@/components/ui/section-shell";

export type Testimonial = {
	author: string;
	quote: string;
	date?: string;
	rating: number;
	reviewCount?: number;
	photoCount?: number;
	badge?: "NOVA";
	color?: string;
};

export const testimonials: Testimonial[] = [
	{
		author: "Agnes Cristina mendes",
		reviewCount: 4,
		photoCount: 2,
		date: "3 meses atrás",
		rating: 5,
		color: "#ec3d92",
		quote:
			"Olha eu simplesmente amei, um cuidado, uma simpatia da profissional, cuidado com a minha pele faço bronze há um ano em outro local, mas a profissional que por falta de respeito no meu atendimento acabou me perdendo e a um tempinho vinha falando com essa empresa e eles me ganharam no atendimento, e não me arrependi",
	},
	{
		author: "Natalia Conceição",
		reviewCount: 1,
		date: "3 meses atrás",
		rating: 5,
		color: "#9c6b63",
		quote:
			"Geral! Excelente experiência! O atendimento foi super atencioso desde a chegada e o ambiente é muito agradável e limpo. Os produtos/serviços superaram as minhas expectativas. Com certeza pretendo voltar mais vezes e recomendo para quem procura qualidade.",
	},
	{
		author: "Thaylane Ramos",
		reviewCount: 2,
		date: "2 meses atrás",
		rating: 5,
		color: "#7187a5",
		quote:
			"Eu simplesmente amei o espaço do bronze! Além de ser um ambiente lindo, aconchegante e super agradável, o atendimento das meninas foi maravilhoso. Fui recebida com muito carinho, atenção e cuidado em cada detalhe. Dá para perceber o quanto vocês trabalham com amor e dedicação. Saí de lá me sentindo ainda mais linda e com aquela vontade de voltar sempre! Parabéns pelo espaço e pelo atendimento impecável, meninas! Amei e super recomendo! 💖✨",
	},
	{
		author: "Maria Clara Moraes",
		reviewCount: 2,
		date: "4 meses atrás",
		rating: 5,
		color: "#687a91",
		quote:
			"Excelente atendimento, ambiente lindo, aconchegante e muito bem cuidado! O bronze ficou maravilhoso, feito com muito carinho e profissionalismo. Dá para perceber o cuidado em cada detalhe. Recomendo de olhos fechados para quem busca qualidade, conforto e um resultado incrível!! Parabéns pelo espaço, desejo muito sucesso! ✨🤎",
	},
	{
		author: "Lys",
		reviewCount: 6,
		photoCount: 1,
		date: "Editado 2 meses atrás",
		rating: 5,
		color: "#258ee8",
		badge: "NOVA",
		quote:
			"Eu super recomendo. A Ayla foi uma querida. Super atenciosa e educada. O espaço é lindo, aconchegante e limpinho. Com certeza voltarei mais vezes. E minha marquinha ficou perfeita.",
	},
	{
		author: "noemy gabrielly",
		reviewCount: 1,
		date: "4 meses atrás",
		rating: 5,
		color: "#15969a",
		quote:
			"Fiquei impressionada com a qualidade do atendimento. O espaço é aconchegante, muito bem higienizado e as meninas são extremamente simpáticas. Meu bronze durou bastante e recebi muitos elogios. Voltarei mais vezes. Recomendo super.",
	},
	{
		author: "cleire silva",
		reviewCount: 6,
		date: "4 meses atrás",
		rating: 5,
		color: "#202938",
		quote:
			"Experiência incrível, passando pra agradecer pelo bronzeamento de hoje ficou perfeito!!! O atendimento foi incrível... já vou indicar pra todas as amigas bjoooo...",
	},
	{
		author: "Ariane P.",
		reviewCount: 5,
		photoCount: 4,
		date: "2 meses atrás",
		rating: 5,
		color: "#d46b8d",
		quote:
			"Muito boa experiência, muito cuidadosas e dedicadas. Ótimo bronze com creme pré para um resultado excepcional!!!",
	},
	{
		author: "Edivane Marques",
		reviewCount: 6,
		date: "4 meses atrás",
		rating: 5,
		color: "#3a4c79",
		quote:
			"Eu adorei, o lugar é lindo, bem arrumado e limpinho. O atendimento nota 10. Já logo irei voltar.",
	},
	{
		author: "glaucia alves",
		reviewCount: 7,
		date: "4 meses atrás",
		rating: 4,
		color: "#798f45",
		quote:
			"Tive uma ótima experiência. Fui muito bem atendida e estou satisfeita com meu resultado. Já na primeira sessão a marquinha ficou evidente e com um aspecto natural como eu queria.",
	},
	{
		author: "Vânia Santos",
		reviewCount: 36,
		photoCount: 6,
		date: "3 meses atrás",
		rating: 4,
		color: "#7d9488",
		quote:
			"Super amei o atendimento, o espaço aconchegante e tudo bem organizado, o resultado excelente... super indico.",
	},
	{
		author: "Gabriel Purificação",
		reviewCount: 2,
		date: "2 meses atrás",
		rating: 5,
		color: "#4e6174",
		quote:
			"Levei minha esposa no bronze UP sábado e nunca a vi tão feliz, experiência e atendimento sensacionais, recomendo muito.",
	},
	{
		author: "Lalennya Costa",
		reviewCount: 3,
		date: "2 meses atrás",
		rating: 5,
		color: "#8a43c4",
		quote:
			"Ser mãe é viver com o coração inteiro voltado para outra pessoa, e muitas vezes a gente acaba se deixando um pouquinho de lado. Hoje, no Bronze Up, tive um momento que foi muito mais do que um bronzeamento: foi um momento de autocuidado, de me olhar com carinho e lembrar que eu também mereço me sentir bem. Saí de lá me sentindo renovada, mais confiante e com uma energia diferente, como se tivesse recarregado as minhas forças. Como mãe, esses pequenos momentos fazem uma diferença enorme na nossa autoestima e na forma como encaramos a rotina. Obrigada, Bronze Up, por proporcionar essa experiência tão especial. Às vezes, tudo o que a gente precisa é de um tempinho para nós mesmas para voltar para casa ainda mais felizes e cheias de energia para cuidar de quem amamos. 💕✨",
	},
	{
		author: "Julia S",
		reviewCount: 4,
		date: "3 meses atrás",
		rating: 5,
		color: "#19a4c4",
		quote:
			"Depois que fiz a primeira vez, não quero ficar mais sem!!! É viciantes, atendimento impecável.",
	},
	{
		author: "Cristiane",
		reviewCount: 2,
		date: "4 meses atrás",
		rating: 5,
		color: "#d55b19",
		quote:
			"Lugar aconchegante, excelente atendimento... super indico.",
	},
	{
		author: "Tuane Gonçalves",
		reviewCount: 11,
		date: "2 meses atrás",
		rating: 5,
		color: "#7d8d91",
		quote: "Amei o atendimento e o espaço.",
	},
	{
		author: "Karen Kaneko",
		reviewCount: 3,
		date: "41 minutos atrás",
		rating: 5,
		color: "#e44090",
		badge: "NOVA",
		quote: "Proprietária e Stefanie são 10, recomendo. Manutenção impecável.",
	},
	{
		author: "Adriana Chatagnier",
		reviewCount: 6,
		photoCount: 12,
		date: "2 horas atrás",
		rating: 4,
		color: "#ec4a90",
		badge: "NOVA",
		quote: "Marquinha excelente, atendimento maravilhoso!",
	},
	{
		author: "Sabrina 83",
		reviewCount: 2,
		date: "2 dias atrás",
		rating: 5,
		color: "#344b63",
		badge: "NOVA",
		quote: "Simplesmente amei, como sempre.",
	},
	{
		author: "Beatriz Cruz (Bea)",
		reviewCount: 9,
		photoCount: 3,
		date: "3 dias atrás",
		rating: 5,
		color: "#1f4f62",
		badge: "NOVA",
		quote:
			"Eu simplesmente amo a Bronze Up como um todo! Desde o primeiro atendimento online até a experiência presencial, tudo é impecável. Vale muito a pena conhecer o espaço e se apaixonar por cada detalhe! E não posso deixar de falar dos biquínis: também comprei modelos lindos por lá para o fim de ano. É realmente um espaço completo, onde você encontra cuidado, atendimento maravilhoso e produtos incríveis. Sou fã e indico muito! ❤️",
	},
];

export function TestimonialsSection() {
	const carouselRef = useRef<HTMLDivElement>(null);
	const [expandedItem, setExpandedItem] = useState<Testimonial | null>(null);

	const scrollCarousel = (direction: 1 | -1) => {
		carouselRef.current?.scrollBy({
			left: direction * 420,
			behavior: "smooth",
		});
	};

	const total = testimonials.length;
	const average =
		testimonials.length > 0
			? testimonials.reduce((sum, item) => sum + item.rating, 0) /
			  testimonials.length
			: 0;

	return (
		<SectionShell tone="white">
			<Container>
				<h2 className="text-center text-[clamp(2rem,4vw,3.5rem)] font-normal uppercase tracking-[.02em] text-[#777777]">
					Histórias reais, resultados comprovados
				</h2>

				{testimonials.length > 0 ? (
					<div className="mt-10 grid gap-6 lg:grid-cols-[240px_1fr]">
						<aside className="flex min-h-52 flex-col justify-center rounded-2xl border border-[#ece6da] bg-[#fffdfa] px-5 py-6 text-center shadow-[0_14px_35px_-24px_rgba(75,55,20,.45)] lg:border-r lg:border-r-[#e4e4e4]">
							<p className="text-sm font-semibold uppercase tracking-[.18em] text-[#777]">
								Excelente
							</p>
							<p
								className="mt-3 text-[2.35rem] leading-none tracking-[.04em] text-[#fbbb04]"
								aria-label={`${average.toFixed(1)} estrelas`}
							>
								★★★★★
							</p>
							<p className="mt-4 text-[.95rem] leading-6 text-[#555]">
								Com base em{" "}
								<strong className="text-[#242424]">
									{total}{" "}
									{total === 1 ? "avaliação" : "avaliações"}
								</strong>
							</p>
							<p className="mt-2 text-3xl font-bold tracking-[-.06em]">
								<span className="text-[#4285f4]">G</span>
								<span className="text-[#ea4335]">o</span>
								<span className="text-[#fbbc05]">o</span>
								<span className="text-[#4285f4]">g</span>
								<span className="text-[#34a853]">l</span>
								<span className="text-[#ea4335]">e</span>
							</p>
						</aside>

						<div className="relative min-w-0">
							<button
								type="button"
								aria-label="Avaliação anterior"
								onClick={() => scrollCarousel(-1)}
								className="absolute left-0 top-1/2 z-10 hidden -translate-x-1/2 -translate-y-1/2 size-12 items-center justify-center rounded-full border border-[#d7d7d7] bg-white text-3xl text-[#777] shadow-md md:flex"
							>
								‹
							</button>
							<div
								ref={carouselRef}
								className="flex snap-x snap-mandatory gap-5 overflow-x-auto scroll-smooth px-1 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
							>
								{testimonials.map((item, index) => (
									<article
										key={`${item.author}-${index}`}
										className="flex h-[16.5rem] w-[82vw] max-w-[20rem] shrink-0 snap-start flex-col rounded-xl border border-[#e1e1e1] bg-white p-4 shadow-[0_8px_28px_rgba(0,0,0,.07)] md:w-[18.5rem] lg:w-[calc((100%-2.5rem)/3)] lg:max-w-none"
									>
										<header className="flex items-start gap-3">
											<div
												className="grid size-12 shrink-0 place-items-center rounded-full text-xl font-semibold text-white"
												style={{
													backgroundColor: item.color ?? "#8AA2B1",
												}}
											>
												{item.author.trim().charAt(0).toUpperCase()}
											</div>
											<div className="min-w-0 flex-1">
												<div className="flex items-start justify-between gap-2">
													<p className="text-lg font-semibold leading-tight text-[#242424]">
														{item.author}
													</p>
													<span className="text-2xl font-bold leading-none text-[#4285f4]">
														G
													</span>
												</div>
												<p className="mt-1 text-sm text-[#777]">
													{(item.reviewCount ?? 1) === 1
														? "1 avaliação"
														: `${item.reviewCount ?? 1} avaliações`}
													{item.photoCount
														? ` · ${item.photoCount} fotos`
														: ""}
												</p>
											</div>
										</header>
										<div className="mt-4 flex flex-wrap items-center gap-2">
											<p className="tracking-[.05em] text-[#fbbb04]">
												{"★".repeat(item.rating)}
												{"☆".repeat(5 - item.rating)}
											</p>
											{item.date ? (
												<p className="text-sm text-[#777]">
													{item.date}
												</p>
											) : null}
											{item.badge ? (
												<span className="rounded-md border border-[#ddd] px-2 py-1 text-xs font-semibold">
													{item.badge}
												</span>
											) : null}
										</div>
										<p className="mt-3 line-clamp-5 overflow-hidden text-sm leading-6 text-[#333]">
											{item.quote}
										</p>
										<button
											type="button"
											onClick={() =>
												setExpandedItem(
													expandedItem === item ? null : item
												)
											}
											className="mt-2 self-start text-xs font-semibold text-[#b37a32] underline underline-offset-4"
										>
											{expandedItem === item
												? "Ler menos"
												: "Ler mais"}
										</button>
									</article>
								))}
							</div>
							<button
								type="button"
								aria-label="Próxima avaliação"
								onClick={() => scrollCarousel(1)}
								className="absolute right-0 top-1/2 z-10 hidden -translate-x-1/2 -translate-y-1/2 size-12 items-center justify-center rounded-full border border-[#d7d7d7] bg-white text-3xl text-[#777] shadow-md md:flex"
							>
								›
							</button>
						</div>
					</div>
				) : null}
			</Container>
		</SectionShell>
	);
}
