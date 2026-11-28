-- OPÇÃO 1: Desabilita RLS completamente (mais simples, menos seguro)
-- ALTER TABLE public.clinic_transactions DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE public.protocols DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE public.custom_descriptions DISABLE ROW LEVEL SECURITY;

-- OPÇÃO 2: Adiciona RLS policies que permitem acesso anônimo (mais seguro)
-- Ativa RLS se ainda não estiver ativada
ALTER TABLE public.clinic_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.protocols ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_descriptions ENABLE ROW LEVEL SECURITY;

-- Cria policies que permitem qualquer operação para usuários anônimos
-- Nota: Em produção, você pode querer ser mais específico com as policies

CREATE POLICY "Allow all operations on clinic_transactions for anon users" 
ON public.clinic_transactions
FOR ALL
USING (true)
WITH CHECK (true);

CREATE POLICY "Allow all operations on protocols for anon users" 
ON public.protocols
FOR ALL
USING (true)
WITH CHECK (true);

CREATE POLICY "Allow all operations on custom_descriptions for anon users" 
ON public.custom_descriptions
FOR ALL
USING (true)
WITH CHECK (true);
