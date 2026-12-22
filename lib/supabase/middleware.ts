import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const path = request.nextUrl.pathname
  const isAuthRoute = path.startsWith('/login') || path.startsWith('/registro')
  // Página de inicio pública y su consulta de vista previa (con límite por IP).
  const isPublic = path === '/inicio' || path === '/inicio/ejemplo' || path.startsWith('/api/publico/') ||
    // Páginas legales y solicitudes: tienen que verse sin iniciar sesión (Disposición 954/2025).
    ['/terminos', '/privacidad', '/proteccion-de-datos', '/derecho-de-acceso', '/actualizacion-de-datos', '/seguridad',
      '/legislacion', '/arrepentimiento', '/baja', '/mis-datos', '/api/solicitudes'].includes(path)

  if (!user && !isAuthRoute && !isPublic) {
    const url = request.nextUrl.clone()
    url.pathname = path === '/' ? '/inicio' : '/login'
    return NextResponse.redirect(url)
  }

  if (user && isAuthRoute) {
    const url = request.nextUrl.clone()
    url.pathname = '/'
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}
