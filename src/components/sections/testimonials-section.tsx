import { Container } from "@/components/ui/container";
import { SectionShell } from "@/components/ui/section-shell";
import { testimonials } from "@/data/site-content";

export function TestimonialsSection() {
	const scrollingTestimonials = [...testimonials, ...testimonials];

	return (
		<SectionShell tone="white">
			<Container>
				<div className="flex justify-center">
					<p className="inline-flex items-center gap-2 rounded-full border-2 border-[#D4AF37] px-6 py-3 text-center text-[1.1rem] font-semibold uppercase tracking-[0.08em] text-brown/90">
						<svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 fill-[#B8860B]">
							<path d="M12 2.6l2.9 5.88 6.49.94-4.69 4.57 1.11 6.46L12 17.4l-5.81 3.05 1.11-6.46-4.69-4.57 6.49-.94L12 2.6z" />
						</svg>
						Depoimentos
						<svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 fill-[#B8860B]">
							<path d="M12 2.6l2.9 5.88 6.49.94-4.69 4.57 1.11 6.46L12 17.4l-5.81 3.05 1.11-6.46-4.69-4.57 6.49-.94L12 2.6z" />
						</svg>
					</p>
				</div>

				<div className="mt-14 overflow-hidden">
					<div className="testimonials-marquee-track flex w-max gap-5 pr-5">
						{scrollingTestimonials.map((item, index) => (
						<article
							key={`${item.author}-${index}`}
							className="w-[85vw] max-w-[26.5rem] shrink-0 rounded-2xl border-2 border-[#D4AF37] bg-white p-6 shadow-[0_12px_30px_-20px_rgba(212,175,55,.65)] sm:w-[24rem] lg:w-[26.5rem]"
						>
							<header className="mb-4">
								<div className="flex items-center gap-3">
									<span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-[#8AA2B1] text-[1.1rem] font-semibold uppercase text-white">
										{item.author.trim().charAt(0)}
									</span>
									<p className="text-[1.35rem] font-medium leading-tight text-brown">{item.author}</p>
								</div>
								<div className="mt-3 flex flex-wrap items-center gap-3">
									<span className="text-[0.95rem] leading-none text-[#E7A300]">★★★★★</span>
								</div>
							</header>

							<p className="text-[1.05rem] leading-[1.6] text-brown/95">{item.quote}</p>
						</article>
						))}
					</div>
				</div>
			</Container>
		</SectionShell>
	);
}
