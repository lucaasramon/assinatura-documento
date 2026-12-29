CREATE TABLE `blocos` (
	`documento_id` text NOT NULL,
	`conjunto` text NOT NULL,
	`indice` integer NOT NULL,
	`dados` blob NOT NULL,
	PRIMARY KEY(`documento_id`, `conjunto`, `indice`)
);
--> statement-breakpoint
CREATE TABLE `documentos` (
	`id` text PRIMARY KEY NOT NULL,
	`acesso_hash` text NOT NULL,
	`status` text DEFAULT 'enviando' NOT NULL,
	`tipo` text NOT NULL,
	`tamanho` integer NOT NULL,
	`paginas` integer,
	`avisos` text,
	`tem_assinatura` integer DEFAULT false NOT NULL,
	`assinado_ref` text,
	`criado_em` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`expira_em` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `documentos_expira` ON `documentos` (`status`,`expira_em`);--> statement-breakpoint
CREATE TABLE `limites` (
	`chave` text PRIMARY KEY NOT NULL,
	`contagem` integer NOT NULL,
	`ate` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `pedidos` (
	`codigo` text PRIMARY KEY NOT NULL,
	`documento_id` text NOT NULL,
	`email` text NOT NULL,
	`valor_centavos` integer NOT NULL,
	`status` text DEFAULT 'pendente' NOT NULL,
	`provedor` text NOT NULL,
	`referencia_externa` text,
	`pix` text,
	`consultado_em` integer DEFAULT 0 NOT NULL,
	`criado_em` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`pago_em` integer
);
--> statement-breakpoint
CREATE INDEX `pedidos_documento` ON `pedidos` (`documento_id`);--> statement-breakpoint
CREATE INDEX `pedidos_referencia` ON `pedidos` (`referencia_externa`);