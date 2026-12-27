package com.tuhospedaje.category;

import tools.jackson.databind.json.JsonMapper;
import com.tuhospedaje.AbstractIntegrationTest;
import com.tuhospedaje.configuration.JwtService;
import com.tuhospedaje.dto.category.CategoryDTO;
import com.tuhospedaje.entity.Category;
import com.tuhospedaje.entity.Lodging;
import com.tuhospedaje.entity.User;
import com.tuhospedaje.enums.RoleEnum;
import com.tuhospedaje.repository.CategoryRepository;
import com.tuhospedaje.repository.LodgingRepository;
import com.tuhospedaje.repository.UserRepository;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Locale;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class CategoryControllerIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JsonMapper objectMapper;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private LodgingRepository lodgingRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private JwtService jwtService;

    private String authHeader;

    @BeforeEach
    void setUp() {
        User admin = User.builder()
                .firstName("Admin")
                .lastName("Test")
                .email("admin-category-test@tuhospedaje.com")
                .password("123456")
                .role(RoleEnum.ADMIN)
                .build();

        User savedAdmin = userRepository.save(admin);
        authHeader = jwtService.generateToken(savedAdmin);
    }

    @Test
    void shouldCreateCategorySuccessfully() throws Exception {
        CategoryDTO request = new CategoryDTO();
        request.setName("Hotel 5 estrellas");
        request.setDescription("Alojamientos de lujo");
        request.setImageUrl("https://cdn.tuhospedaje.test/categories/hotel-5-estrellas.jpg");

        Cookie csrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(post("/api/categories")
                        .cookie(accessCookie(authHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNumber())
                .andExpect(jsonPath("$.name").value("Hotel 5 estrellas"))
                .andExpect(jsonPath("$.description").value("Alojamientos de lujo"));
    }

    @Test
    void shouldReturnConflictWhenCreatingDuplicateCategory() throws Exception {
        Category existing = new Category();
        existing.setName("Cabaña");
        existing.setDescription("Inicial");
        categoryRepository.save(existing);

        CategoryDTO request = new CategoryDTO();
        request.setName("Cabaña");
        request.setDescription("Otra");
        request.setImageUrl("https://cdn.tuhospedaje.test/categories/cabana.jpg");

        Cookie csrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(post("/api/categories")
                        .locale(Locale.forLanguageTag("es"))
                        .cookie(accessCookie(authHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.error")
                        .value("Ya existe una categoría con el nombre: Cabaña"));

        mockMvc.perform(post("/api/categories")
                        .locale(Locale.ENGLISH)
                        .cookie(accessCookie(authHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.error")
                        .value("A category with the name Cabaña already exists."));

        // The rejected request must leave stored data unchanged.
        assertEquals(1, categoryRepository.count());
        assertTrue(categoryRepository.existsByName("Cabaña"));
    }

    @Test
    void shouldReturnConflictWhenUpdatingCategoryWithDuplicateName() throws Exception {
        Category first = new Category();
        first.setName("Hotel");
        first.setDescription("Original");
        Category savedFirst = categoryRepository.save(first);

        Category second = new Category();
        second.setName("Hostel");
        second.setDescription("Otro");
        Category savedSecond = categoryRepository.save(second);

        CategoryDTO request = new CategoryDTO();
        request.setName("Hostel");
        request.setDescription("Renombrada");

        Cookie csrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(put("/api/categories/{id}", savedFirst.getId())
                        .locale(Locale.forLanguageTag("es"))
                        .cookie(accessCookie(authHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.error")
                        .value("Ya existe una categoría con el nombre: Hostel"));

        mockMvc.perform(put("/api/categories/{id}", savedFirst.getId())
                        .locale(Locale.ENGLISH)
                        .cookie(accessCookie(authHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.error")
                        .value("A category with the name Hostel already exists."));

        // The rejected request must leave stored data unchanged.
        assertEquals("Hotel", categoryRepository.findById(savedFirst.getId()).orElseThrow().getName());
        assertEquals("Hostel", categoryRepository.findById(savedSecond.getId()).orElseThrow().getName());
    }

    @Test
    void shouldListCategories() throws Exception {
        Category one = new Category();
        one.setName("Hotel");
        categoryRepository.save(one);

        Category two = new Category();
        two.setName("Hostel");
        categoryRepository.save(two);

        mockMvc.perform(get("/api/categories")
                        .cookie(accessCookie(authHeader)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").exists());
    }

    @Test
    void shouldGetCategoryById() throws Exception {
        Category category = new Category();
        category.setName("Posada");
        Category saved = categoryRepository.save(category);

        mockMvc.perform(get("/api/categories/{id}", saved.getId())
                        .cookie(accessCookie(authHeader)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(saved.getId()))
                .andExpect(jsonPath("$.name").value("Posada"));
    }

    @Test
    void shouldReturnNotFoundWhenGetCategoryByIdDoesNotExist() throws Exception {
        mockMvc.perform(get("/api/categories/{id}", 999L)
                        .cookie(accessCookie(authHeader)))
                .andExpect(status().isNotFound());
    }

    @Test
    void shouldUpdateCategorySuccessfully() throws Exception {
        Category category = new Category();
        category.setName("Hotel");
        category.setDescription("Original");
        Category saved = categoryRepository.save(category);

        CategoryDTO request = new CategoryDTO();
        request.setName("Hotel Boutique");
        request.setDescription("Actualizado");

        Cookie csrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(put("/api/categories/{id}", saved.getId())
                        .cookie(accessCookie(authHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(saved.getId()))
                .andExpect(jsonPath("$.name").value("Hotel Boutique"))
                .andExpect(jsonPath("$.description").value("Actualizado"));
    }

    @Test
    void shouldPreserveStoredImageWhenEditOmitsImageUrlAfterReload() throws Exception {
        Category category = new Category();
        category.setName("Cabaña con imagen");
        category.setDescription("Original");
        category.setImageUrl("https://cdn.tuhospedaje.test/categories/original.jpg");
        Category saved = categoryRepository.save(category);

        var request = objectMapper.createObjectNode()
                .put("name", "Cabaña renovada")
                .put("description", "Actualizada");
        assertFalse(request.has("imageUrl"));

        Cookie csrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(put("/api/categories/{id}", saved.getId())
                        .cookie(accessCookie(authHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/categories/{id}", saved.getId())
                        .cookie(accessCookie(authHeader)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.imageUrl")
                        .value("https://cdn.tuhospedaje.test/categories/original.jpg"));
    }

    @Test
    void shouldReturnNotFoundWhenUpdatingCategoryDoesNotExist() throws Exception {
        CategoryDTO request = new CategoryDTO();
        request.setName("No existe");

        Cookie csrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(put("/api/categories/{id}", 888L)
                        .cookie(accessCookie(authHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isNotFound());
    }

    @Test
    void shouldDeleteCategorySuccessfully() throws Exception {
        Category category = new Category();
        category.setName("Temporal");
        Category saved = categoryRepository.save(category);

        Cookie csrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(delete("/api/categories/{id}", saved.getId())
                        .cookie(accessCookie(authHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue()))
                .andExpect(status().isNoContent());

        assertFalse(categoryRepository.existsById(saved.getId()));
    }

    @Test
    void shouldReturnUnauthorizedWhenDeletingCategoryWithoutToken() throws Exception {
        Category category = new Category();
        category.setName("Anon Delete");
        Category saved = categoryRepository.save(category);

        Cookie csrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(delete("/api/categories/{id}", saved.getId())
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue()))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void shouldReturnForbiddenWhenDeletingCategoryWithUserRole() throws Exception {
        Category category = new Category();
        category.setName("User Role Delete");
        Category saved = categoryRepository.save(category);

        User regularUser = User.builder()
                .firstName("Regular")
                .lastName("User")
                .email("regular-cat-delete@tuhospedaje.com")
                .password("123456")
                .role(RoleEnum.USER)
                .build();
        User savedUser = userRepository.save(regularUser);
        String userToken = jwtService.generateToken(savedUser);

        Cookie csrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(delete("/api/categories/{id}", saved.getId())
                        .cookie(accessCookie(userToken))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue()))
                .andExpect(status().isForbidden());
    }

    @Test
    void shouldKeepCategoryAndLodgingsWhenDeletingUsedCategory() throws Exception {
        Category category = new Category();
        category.setName("En uso");
        Category savedCategory = categoryRepository.save(category);
        Lodging lodging = new Lodging();
        lodging.setName("Alojamiento de categoría en uso");
        lodging.setDescription("No debe perder su categoría");
        lodging.setAddress("Calle 1");
        lodging.setCity("Bariloche");
        lodging.setCountry("Argentina");
        lodging.setPhoneNumber("123456789");
        lodging.setEmail("used-category-lodging@tuhospedaje.com");
        lodging.setPricePerNight(new java.math.BigDecimal("100.00"));
        lodging.setMaxGuests(2);
        lodging.setCategory(savedCategory);
        lodgingRepository.save(lodging);

        Cookie csrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(delete("/api/categories/{id}", savedCategory.getId())
                        .locale(Locale.forLanguageTag("es"))
                        .cookie(accessCookie(authHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.error").value(
                        "No se puede eliminar la categoría: 1 alojamiento(s) la están usando"));

        mockMvc.perform(delete("/api/categories/{id}", savedCategory.getId())
                        .locale(Locale.ENGLISH)
                        .cookie(accessCookie(authHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.error").value(
                        "Cannot delete the category: 1 lodging(s) are using it."));

        assertTrue(categoryRepository.existsById(savedCategory.getId()));
        assertTrue(lodgingRepository.countByCategoryId(savedCategory.getId()) == 1);
    }

    @Test
    void shouldReturnNotFoundWhenDeletingCategoryDoesNotExist() throws Exception {
        Cookie csrfCookie = obtainCsrfCookie(mockMvc);
        mockMvc.perform(delete("/api/categories/{id}", 777L)
                        .cookie(accessCookie(authHeader))
                        .cookie(csrfCookie)
                        .header("X-XSRF-TOKEN", csrfCookie.getValue()))
                .andExpect(status().isNotFound());
    }
}
