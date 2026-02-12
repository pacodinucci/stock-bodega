import Image from "next/image";
import Link from "next/link";

export const AuthLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <div className="min-h-screen w-full grid grid-cols-1 md:grid-cols-2">
      {/* Left half (full image) */}
      <div className="relative hidden md:block">
        <Image
          src="/brotes.webp"
          alt="Brotes"
          fill
          priority
          className="object-cover"
          sizes="50vw"
        />
      </div>

      {/* Right half */}
      <div className="flex min-h-screen items-center justify-center p-6 md:p-10">
        <div className="flex w-full max-w-sm flex-col gap-6">
          <Link
            href="/"
            className="flex items-center gap-2 self-center font-medium"
          >
            <Image
              src={"/logos/logogaviotas-dark.svg"}
              alt="Al Este Stock"
              width={60}
              height={60}
              priority
            />
            Bodega Al Este
          </Link>

          {children}
        </div>
      </div>
    </div>
  );
};
